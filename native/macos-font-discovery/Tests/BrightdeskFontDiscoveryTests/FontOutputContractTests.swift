import Foundation
import XCTest
@testable import BrightdeskFontDiscoveryCore

final class FontOutputContractTests: XCTestCase {
    func testSystemFontJSONDoesNotClaimBrightdeskAssetOwnership() throws {
        let record = SystemFontCollection(
            source: "system",
            platform: "macos",
            provider: "macos-coretext",
            families: [
                SystemFontFamily(
                    familyName: "Aptos",
                    faces: [
                        SystemFontFace(
                            faceName: "Aptos",
                            postScriptName: "Aptos",
                            style: "normal",
                            weight: 400,
                            italic: false,
                            oblique: false,
                            axes: [],
                            languages: nil
                        )
                    ]
                )
            ]
        )

        let data = try JSONEncoder().encode(record)
        let object = try XCTUnwrap(
            JSONSerialization.jsonObject(with: data) as? [String: Any]
        )
        let families = try XCTUnwrap(object["families"] as? [[String: Any]])
        let faces = try XCTUnwrap(families.first?["faces"] as? [[String: Any]])
        let face = try XCTUnwrap(faces.first)

        XCTAssertEqual(object["source"] as? String, "system")
        XCTAssertEqual(object["platform"] as? String, "macos")
        XCTAssertEqual(object["provider"] as? String, "macos-coretext")
        XCTAssertEqual(families.first?["familyName"] as? String, "Aptos")
        XCTAssertNil(face["path"])
        XCTAssertNil(face["sha256"])
        XCTAssertNil(face["url"])
    }

    func testOpenTypeAxisTagUsesFourByteBigEndianEncoding() {
        XCTAssertEqual(openTypeAxisTag(0x77676874), "wght")
        XCTAssertEqual(openTypeAxisTag(0x77647468), "wdth")
        XCTAssertNil(openTypeAxisTag(0x77676800))
    }

    func testCoreTextWeightIsConvertedToAValidCSSWeight() {
        XCTAssertEqual(cssWeight(fromCoreText: 0.0), 400)
        XCTAssertEqual(cssWeight(fromCoreText: -1.0), 100)
        XCTAssertEqual(cssWeight(fromCoreText: 1.0), 900)
        XCTAssertTrue((1...1000).contains(cssWeight(fromCoreText: -0.37)))
    }

    func testCoreTextWeightIsClampedBeforeMapping() {
        XCTAssertEqual(cssWeight(fromCoreText: -5.0), 100)
        XCTAssertEqual(cssWeight(fromCoreText: 5.0), 900)
    }

    func testProcessScopedFontRegistrationsAreExcluded() {
        XCTAssertTrue(shouldExcludeProcessRegisteredFont(scope: .process))
        XCTAssertFalse(shouldExcludeProcessRegisteredFont(scope: .persistent))
        XCTAssertFalse(shouldExcludeProcessRegisteredFont(scope: .session))
        XCTAssertFalse(shouldExcludeProcessRegisteredFont(scope: .none))
    }
#if canImport(CoreText)
    func testCoreTextEnumeratesAvailableMacOSFontFaces() throws {
        let collection = try enumerateSystemFonts()
        XCTAssertEqual(collection.source, "system")
        XCTAssertEqual(collection.platform, "macos")
        XCTAssertEqual(collection.provider, "macos-coretext")
        XCTAssertFalse(collection.families.isEmpty)

        for family in collection.families {
            XCTAssertFalse(family.familyName.isEmpty)
            XCTAssertFalse(family.faces.isEmpty)
            for face in family.faces {
                XCTAssertFalse(face.faceName.isEmpty)
                XCTAssertTrue((1...1000).contains(face.weight))
                XCTAssertFalse(face.italic && face.oblique)
                for axis in face.axes {
                    XCTAssertEqual(axis.tag.utf8.count, 4)
                    XCTAssertLessThanOrEqual(axis.min, axis.defaultValue)
                    XCTAssertLessThanOrEqual(axis.defaultValue, axis.max)
                    if axis.tag == "wght" {
                        XCTAssertEqual(Int(axis.defaultValue.rounded()), face.weight)
                    }
                }
            }
        }
    }
#endif

}
