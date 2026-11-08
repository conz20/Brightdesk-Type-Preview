# macOS Core Text system-font collector

This directory contains the first native operating-system font collector for Brightdesk Type Preview.

## What it does

- Uses `CTFontCollectionCreateFromAvailableFonts` and `CTFontCollectionCreateMatchingFontDescriptors` to enumerate fonts available to the macOS user session.
- Reads each face's family, display and PostScript names, style traits and language metadata from Core Text.
- Reads real variation axis identifiers and min/default/max values through `CTFontCopyVariationAxes`.
- Uses the real integer default of an exposed `wght` axis. When there is no `wght` axis, it converts Core Text's normalized weight trait to an approximate CSS weight; the conversion is explicitly an estimate, not a font-file measurement.
- Excludes fonts registered only for the current process, so app-private bundled fonts are not reported as operating-system fonts.
- Emits the shared JSON contract consumed by `discoverSystemFonts`.

The collector does not open or copy font files, calculate checksums, install fonts, alter font settings, access the network or upload document/specimen text.

## Build and test on macOS

Requires Swift 5.9 or newer and macOS 10.15 or newer.

From this directory:

```sh
swift test
swift build -c release --product brightdesk-font-discovery
.build/release/brightdesk-font-discovery
```

The last command writes one JSON object to standard output. Diagnostics go to standard error. The resulting object uses:

- `source: "system"`
- `platform: "macos"`
- `provider: "macos-coretext"`
- `families[].familyName`
- `families[].faces[]` with exact face/PostScript names, style, integer weight, italic/oblique flags, axes and optional languages

No path, URL, font binary or SHA-256 field is emitted.

## Platform and verification boundary

This package implements only the macOS Core Text provider. Windows DirectWrite and Linux Fontconfig collectors remain separate implementation tasks.

The Swift source and unit tests have been added to the Type Preview draft branch, but no macOS build or test pass is claimed yet. The connected private macOS runner was previously observed offline, and this development container is Linux; the actual Core Text target must be built and tested on macOS before it is considered verified.

## Apple API references

- [CTFontCollectionCreateFromAvailableFonts](https://developer.apple.com/documentation/coretext/ctfontcollectioncreatefromavailablefonts%28_%3A%29)
- [CTFontCollectionCreateMatchingFontDescriptors](https://developer.apple.com/documentation/coretext/ctfontcollectioncreatematchingfontdescriptors%28_%3A%29)
- [CTFontDescriptorCopyAttribute](https://developer.apple.com/documentation/coretext/ctfontdescriptorcopyattribute%28_%3A_%3A%29)
- [CTFontCopyVariationAxes](https://developer.apple.com/documentation/coretext/ctfontcopyvariationaxes%28_%3A%29)
- [CTFontManagerCopyRegisteredFontDescriptors](https://developer.apple.com/documentation/coretext/ctfontmanagercopyregisteredfontdescriptors%28_%3A_%3A%29)
