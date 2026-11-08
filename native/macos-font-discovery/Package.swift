// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "BrightdeskMacOSFontDiscovery",
    platforms: [.macOS(.v10_15)],
    products: [
        .executable(name: "brightdesk-font-discovery", targets: ["BrightdeskFontDiscovery"])
    ],
    targets: [
        .executableTarget(
            name: "BrightdeskFontDiscovery",
            path: "Sources/BrightdeskFontDiscovery"
        ),
        .testTarget(
            name: "BrightdeskFontDiscoveryTests",
            dependencies: ["BrightdeskFontDiscovery"],
            path: "Tests/BrightdeskFontDiscoveryTests"
        )
    ]
)
