import Foundation
import CoreFoundation
import CoreText

struct SystemFontCollection: Codable, Equatable {
    let source: String
    let platform: String
    let provider: String
    let families: [SystemFontFamily]
}

struct SystemFontFamily: Codable, Equatable {
    let familyName: String
    let faces: [SystemFontFace]
}

struct SystemFontFace: Codable, Equatable {
    let faceName: String
    let postScriptName: String?
    let style: String
    let weight: Int
    let italic: Bool
    let oblique: Bool
    let axes: [SystemFontAxis]
    let languages: [String]?
}

struct SystemFontAxis: Codable, Equatable {
    let tag: String
    let min: Double
    let defaultValue: Double
    let max: Double

    enum CodingKeys: String, CodingKey {
        case tag
        case min
        case defaultValue = "default"
        case max
    }
}

enum DiscoveryError: Error, CustomStringConvertible {
    case collectionUnavailable
    case invalidFontDescriptor
    case missingFamilyName

    var description: String {
        switch self {
        case .collectionUnavailable:
            return "Core Text could not create the available-font collection."
        case .invalidFontDescriptor:
            return "Core Text returned an invalid font descriptor."
        case .missingFamilyName:
            return "Core Text returned a font without a family name."
        }
    }
}

func openTypeAxisTag(_ value: UInt32) -> String? {
    let bytes: [UInt8] = [
        UInt8((value >> 24) & 0xff),
        UInt8((value >> 16) & 0xff),
        UInt8((value >> 8) & 0xff),
        UInt8(value & 0xff)
    ]
    guard bytes.allSatisfy({ (0x20...0x7e).contains($0) }),
          let tag = String(bytes: bytes, encoding: .ascii) else {
        return nil
    }
    return tag
}

/// Converts Core Text's documented -1...1 normalized weight trait to a
/// conventional CSS weight. This is a display/matching estimate when a real
/// OpenType wght axis is not exposed by the installed face.
func cssWeight(fromCoreText value: Double) -> Int {
    let normalized = min(1.0, max(-1.0, value))
    let mapped = normalized < 0
        ? 400.0 + (normalized * 300.0)
        : 400.0 + (normalized * 500.0)
    return min(900, max(100, Int(mapped.rounded())))
}

private func stringAttribute(
    _ descriptor: CTFontDescriptor,
    _ key: CFString
) -> String? {
    guard let value = CTFontDescriptorCopyAttribute(_descriptor, key) else {
        return nil
    }
    return value as? String
}

private func number(
    in dictionary: [CFString: Any],
    key: CFString
) -> Double? {
    (dictionary[key] as? NSNumber)?.doubleValue
}

private func variationAxes(for font: CTFont) -> [SystemFontAxis] {
    guard let rawAxes = CTFontCopyVariationAxes(font) as? [[CFString: Any]] else {
        return []
    }

    return rawAxes.compactMap { axis in
        guard
            let identifier = axis[kCTFontVariationAxisIdentifierKey] as? NSNumber,
            let minimum = number(in: axis, key: kCTFontVariationAxisMinimumValueKey),
            let defaultValue = number(in: axis, key: kCTFontVariationAxisDefaultValueKey),
            let maximum = number(in: axis, key: kCTFontVariationAxisMaximumValueKey),
            let tag = openTypeAxisTag(identifier.uint32Value),
            minimum.isFinite,
            defaultValue.isFinite,
            maximum.isFinite,
            minimum <= defaultValue,
            defaultValue <= maximum
        else {
            return nil
        }

        return SystemFontAxis(
            tag: tag,
            min: minimum,
            defaultValue: defaultValue,
            max: maximum
        )
    }
}

private func normalizedFace(
    from descriptor: CTFontDescriptor,
    familyName: String
) throws -> SystemFontFace {
    let displayName = stringAttribute(descriptor, kCTFontDisplayNameAttribute)
    let postScriptName = stringAttribute(descriptor, kCTFontNameAttribute)
    let styleName = stringAttribute(descriptor, kCTFontStyleNameAttribute) ?? ""
    let faceName = displayName ?? postScriptName ?? styleName
    guard !faceName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
        throw DiscoveryError.invalidFontDescriptor
    }

    let font = CTFontCreateWithFontDescriptor(descriptor, 12.0, nil)
    let traits = CTFontDescriptorCopyAttribute(
        descriptor,
        kCTFontTraitsAttribute
    ) as? [CFString: Any] ?? [:]
    let variationAxes = variationAxes(for: font)
    let weightAxis = variationAxes.first(where: { $0.tag == "wght" })

    let traitWeight = number(in: traits, key: kCTFontWeightTrait) ?? 0.0
    let weight = weightAxis.map {
        min(1000, max(1, Int($0.defaultValue.rounded())))
    } ?? cssWeight(fromCoreText: traitWeight)

    let symbolicTraits = CTFontGetSymbolicTraits(font)
    let styleLowercase = styleName.lowercased()
    let oblique = styleLowercase.contains("oblique")
    let italic = !oblique && (
        symbolicTraits.contains(.traitItalic) ||
        styleLowercase.contains("italic")
    )
    let style = oblique ? "oblique" : (italic ? "italic" : "normal")

    let languages = (
        CTFontDescriptorCopyAttribute(descriptor, kCTFontLanguagesAttribute)
            as? [String]
    )?.filter { !$0.isEmpty }

    return SystemFontFace(
        faceName: faceName,
        postScriptName: postScriptName,
        style: style,
        weight: weight,
        italic: italic,
        oblique: oblique,
        axes: variationAxes,
        languages: languages?.isEmpty == false ? languages : nil
    )
}

/// Enumerates fonts available to this macOS process through Core Text.
/// No font files are opened, copied, installed, uploaded or downloaded.
func enumerateSystemFonts() throws -> SystemFontCollection {
    guard let collection = CTFontCollectionCreateFromAvailableFonts(nil) else {
        throw DiscoveryError.collectionUnavailable
    }
    guard let descriptors = CTFontCollectionCreateMatchingFontDescriptors(collection) else {
        throw DiscoveryError.collectionUnavailable
    }

    var groupedFaces: [String: [SystemFontFace]] = [:]
    let count = CFArrayGetCount(descriptors)

    for index in 0..<count {
        guard let value = CFArrayGetValueAtIndex(descriptors, index) else {
            continue
        }
        let descriptor = unsafeBitCast(value, to: CTFontDescriptor.self)
        guard let familyName = stringAttribute(
            descriptor,
            kCTFontFamilyNameAttribute
        ), !familyName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            continue
        }

        let face = try normalizedFace(
            from: descriptor,
            familyName: familyName
        )
        groupedFaces[familyName, default: []].append(face)
    }

    let families = groupedFaces.keys.sorted().map { familyName in
        let faces = (groupedFaces[familyName] ?? []).sorted {
            if $0.faceName != $1.faceName {
                return $0.faceName < $1.faceName
            }
            if $0.weight != $1.weight {
                return $0.weight < $1.weight
            }
            return $0.style < $1.style
        }
        return SystemFontFamily(familyName: familyName, faces: faces)
    }

    return SystemFontCollection(
        source: "system",
        platform: "macos",
        provider: "macos-coretext",
        families: families
    )
}

private func writeJSON(_ collection: SystemFontCollection) throws {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys]
    let data = try encoder.encode(collection)
    guard let output = String(data: data, encoding: .utf8) else {
        throw CocoaError(.fileWriteInapplicableStringEncoding)
    }
    print(output)
}

@main
enum BrightdeskFontDiscoveryCommand {
    static func main() {
        guard CommandLine.arguments.count == 1 else {
            fputs("Usage: brightdesk-font-discovery\n", stderr)
            exit(EXIT_FAILURE)
        }

        do {
            try writeJSON(enumerateSystemFonts())
        } catch {
            fputs("Brightdesk font discovery: \(error)\n", stderr)
            exit(EXIT_FAILURE)
        }
    }
}
