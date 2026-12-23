# Local system-font discovery and Microsoft compatibility

> **Update, 18 December 2026:** The Linux collector now reports variable-font axes by reading each font's `fvar` table, and lists a variable font once instead of repeating its named instances. Its results are tested against real files in Brightdesk-Fonts.

**Status:** Adapter orchestration and metadata normalisation are implemented. The reviewed native collector sources for Windows DirectWrite, macOS Core Text and Linux Fontconfig have now been built, staged and live-tested on Node.js 26.14.0 in public consuming-repository workflows: Suite PR [#199](https://github.com/conz20/Brightdesk-suite/pull/199), native matrix [#49207948991](https://github.com/conz20/Brightdesk-suite/actions/runs/49207948991), and Pages PR [#308](https://github.com/conz20/Brightdesk-Pages/pull/308), native matrix [#49211576925](https://github.com/conz20/Brightdesk-Pages/actions/runs/49211576925). Each platform exercised the helper through the trusted host adapter and passed its live acceptance tests, including metadata privacy checks. The Suite PR also passed its macOS universal installer/resource verification [#49207949065](https://github.com/conz20/Brightdesk-suite/actions/runs/49207949065), including both `arm64` and `x86_64` helper slices. Type Preview's own private-repository quality and native workflow runs still fail before runner assignment (`runner_id: 0`, no steps and no usable logs); those failures do not establish a native compiler/source failure. The Pages and Suite integrations remain open draft PRs, not merged product-main features. Pages standalone installer artifacts and real installed-app rendering/save/reopen checks remain outstanding.

## Goal

Allow Brightdesk to use fonts already installed on the customer's computer, including Microsoft Windows and Office families, without copying those font files into Brightdesk, downloading cloud fonts or relying on a remote service.

The complete reference inventories are maintained in [Brightdesk-Fonts Microsoft font compatibility](https://github.com/conz20/Brightdesk-Fonts/blob/e1a206a4f4e06e17fe857bce9fc4b77dad1ad20d/docs/microsoft-font-compatibility.md).

## Two distinct font sources

Type Preview must keep these sources separate:

1. **Brightdesk-bundled fonts** — approved by Brightdesk-Fonts with a local asset path, checksum, provenance and licence evidence. Continue using the current per-file face metadata contract.
2. **Operating-system fonts** — reported by a platform adapter from fonts installed on the customer's own machine. Store the exact family/face names and metadata returned by the OS. Do not invent an asset path or checksum, copy the binary into the Brightdesk catalogue, or claim Brightdesk owns the font.

The normalised output has a top-level `source: "system"` field, the platform and provider names, and a `families` array. Each family preserves its original family name and each face preserves the exact face/PostScript name, style, weight, flags, axes and any returned script/language metadata.

## Implemented adapter and metadata API

`discoverSystemFonts(adapter)` is the common entry point. It accepts a local adapter object containing:

- `platform`: exactly `windows`, `macos` or `linux`.
- `provider`: the matching provider ID — `windows-directwrite`, `macos-coretext` or `linux-fontconfig`.
- `enumerate()`: an asynchronous function that returns an object containing only `families`.

The supplied adapter is responsible for using the real local operating-system API. Type Preview verifies the platform/provider pairing, invokes the adapter, rejects unexpected adapter-output fields, and normalises the returned family records. The adapter itself must not use network services, Microsoft 365, font marketplaces, remote catalogues or third-party font APIs.

`normalizeSystemFontCollection(input)` can also be used directly with adapter output. The input shape is:

```json
{
  "platform": "windows",
  "provider": "windows-directwrite",
  "families": [
    {
      "familyName": "Segoe UI Variable",
      "faces": [
        {
          "faceName": "Segoe UI Variable Text",
          "postScriptName": "SegoeUIVariableText",
          "style": "normal",
          "weight": 400,
          "italic": false,
          "oblique": false,
          "axes": [
            { "tag": "wght", "min": 300, "default": 400, "max": 700 }
          ],
          "scripts": ["Latn"],
          "languages": ["en"]
        }
      ]
    }
  ]
}
```

The returned collection adds `source: "system"`. The API validates style/weight/axis metadata, preserves duplicate family records rather than merging them, and rejects unrecognised fields. In particular, system-font records cannot contain Brightdesk asset paths, checksums or URLs.

`findSystemFontFamilies(collection, familyName)` returns every installed family record matching a case-insensitive name query. It keeps the original OS-reported spelling and returns duplicate records separately.

The metadata API does not scan the OS, open font files, install fonts or make network requests by itself. It is the shared contract that the native platform collectors must feed.

## Brightdesk catalogue and first-install font collection

`createFontCatalogueCollection({ catalogue, details, installedPackageIds, systemFonts })` combines the approved Brightdesk-Fonts catalogue with the local system-font collection:

- The font catalogue and matching inspected face details must both be schema version 1.
- Every family must have approved redistribution and application-embedding permissions, a safe package ID, a version and exact inspected full-face names.
- A family is marked ready only when its exact package ID appears in the host-supplied `installedPackageIds` list. The host must source that list from the locally verified Brightdesk font store or first-install package manifest; never infer it from the catalogue alone.
- Other approved families remain visible as `download-required`, with their stable package ID and version for the shared picker.
- Local operating-system records are retained separately in the combined collection. They preserve their original OS family/face names, carry the presentation category and collection tag `System Fonts`, and have no Brightdesk asset paths, hashes or source URLs. This tag is added by the adapter for organisation only; it does not change the family name, claim ownership or make an uninstalled font appear.
- Proprietary Office families such as Aptos, Aptos Display, Aptos Mono, Aptos Narrow and Aptos Serif appear only when the local operating-system collector actually reports them. Those names are compatibility test cases, not a hard-coded downloadable catalogue or a promise that every device has them installed.
- Font asset paths, checksums, licence records and upstream URLs are deliberately stripped before the collection reaches the UI.

For the initial 0.1.0 install, the host may mark only those approved Google or redistributable Microsoft family IDs as ready after the full local package has been verified and copied into the shared store. This is a required host-side acceptance condition, not a claim that the installer or shared store is already implemented. Future catalogue entries remain visible but unavailable until the Brightdesk update handler verifies and installs their package. The Design System picker delegates download requests to the host application's Brightdesk-controlled update channel; it does not fetch files or write to disk.

The catalogue adapter is a metadata boundary only. Host-side package installation must still verify the signed Brightdesk package manifest, licence records, compatibility and SHA-256 file digests before adding IDs to the installed list.

## Platform discovery

### macOS — Core Text build and live acceptance passed

The native Swift package is in [native/macos-font-discovery](../native/macos-font-discovery/README.md). It uses Core Text font collections and descriptors to enumerate fonts available to the current macOS session, obtains face names and traits, and reads variation axes when the installed face exposes them. It excludes fonts registered only for the current process, so app-private bundled fonts are not presented as system fonts.

Core Text's normalized weight trait is converted to an approximate CSS weight only when no real `wght` axis is exposed. That value is explicitly an estimate; the actual axis default is used when a `wght` axis is present. Faces whose variable `wght` defaults cannot be represented exactly by the shared integer face contract are skipped rather than silently rounded.

The owner ran `npm run native:build:macos` and `npm run native:test:macos` on a Mac using Node.js 24.22.2. The Swift release build completed, and all three live Core Text acceptance tests passed. The recorded run was on commit `d79acb7c48b048c9f192948902cfa4cb51376b4e`; the follow-up commit `027dff1b5f56c26f34a7804653649f0b209b7e72` changes only Linux and Windows collector test files, not the Core Text source or macOS test. The helper is not yet added to the Suite or ten product packaging pipelines.

### Windows — DirectWrite native build and live acceptance passed in consuming repositories

The native C++ helper is in [native/windows-font-discovery](../native/windows-font-discovery/README.md). It uses `IDWriteFactory::GetSystemFontCollection`, enumerates the returned system families and faces, selects family names for the current Windows user locale (then en-US, then the first available locale), and returns full/PostScript face names, weight and style.

The collector queries `IDWriteFont3::GetLocality` and includes a face only when DirectWrite reports `DWRITE_LOCALITY_LOCAL`. Downloadable or partially local fonts are excluded. It does not use a font-download queue, request file fragments or fetch Office cloud fonts. This filter is important because a system font collection can describe fonts whose files are not fully local; DirectWrite documents that fully local files always report LOCAL, while downloadable files may report other locality states ([GetLocality](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_3/nf-dwrite_3-idwritefont3-getlocality), [DirectWrite interfaces](https://learn.microsoft.com/en-us/windows/win32/directwrite/interfaces)).

For variable faces, the helper queries `IDWriteFontFace5` and its `IDWriteFontResource`, reading `DWRITE_FONT_AXIS_RANGE`, default axis values and variable-axis attributes. It keeps actual four-character tags/ranges and uses the exact default for `wght`. A `wght` default that cannot be represented by Brightdesk's integer weight contract is rejected rather than rounded. DirectWrite's variable-axis structures and interfaces are available from Windows 10 Build 16299 (version 1709); older systems can still return static face metadata only where the locality interface exists ([IDWriteFontFace5](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_3/nn-dwrite_3-idwritefontface5), [DWRITE_FONT_AXIS_RANGE](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_3/ns-dwrite_3-dwrite_font_axis_range), [GetDefaultFontAxisValues](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_3/nf-dwrite_3-idwritefontresource-getdefaultfontaxisvalues), [DWRITE_FONT_AXIS_TAG](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_3/ne-dwrite_3-dwrite_font_axis_tag), [DirectWrite axis-tag macro](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_3/nf-dwrite_3-dwrite_make_font_axis_tag)).

The JavaScript bridge is exported as `createWindowsDirectWriteAdapter`. It requires an executable file beneath the explicitly trusted resources directory, launches without a shell or arguments, restricts the inherited environment and bounds runtime/output. Build and live acceptance have passed on a GitHub-hosted Windows runner in Suite PR #199 and Pages PR #308, including execution through the trusted host adapter, DirectWrite enumeration, and checks that output contains no font paths, file hashes or remote URLs. The Type Preview repository's own private workflow did not start because GitHub allocated no runner; use the consuming-repository runs above as the current native acceptance evidence, not as a claim that Type Preview's own CI passed.

See [Microsoft's DirectWrite font enumeration guidance](https://learn.microsoft.com/en-us/windows/win32/directwrite/introducing-directwrite).

### Linux — Fontconfig native build and live acceptance passed

The native C helper is in [native/linux-font-discovery](../native/linux-font-discovery/README.md). It uses Fontconfig `FcFontList` and typed pattern accessors directly, not the `fc-list` command. It collects family, style, full face name, PostScript name, weight and slant; maps Fontconfig weight values to OpenType numbers with `FcWeightToOpenTypeDouble`; groups faces by exact family name; and emits the common JSON contract. It requires the local Fontconfig runtime library (minimum 2.12.92 for the weight conversion API).

The helper deliberately emits `axes: []`: Fontconfig's selected properties do not provide per-axis min/default/max ranges. A `fontvariations` string is not enough to claim complete axis metadata, so the collector does not invent it. Language coverage is also not included in this first pass.

The secure JavaScript bridge is exported as `createLinuxFontconfigAdapter`. It requires the helper to resolve to an executable file beneath the explicitly trusted resource directory, runs it without a shell or arguments, restricts inherited environment variables, and bounds runtime/output. On the current PR head `027dff1b5f56c26f34a7804653649f0b209b7e72`, `npm run native:build:linux` passed on Debian GNU/Linux 13 with GCC 14.2.0, GNU ld 2.44 and Fontconfig 2.15.0. `npm run native:test:linux` passed all three collector integration tests (3 passed, 0 failed, 0 skipped). A live run discovered 424 families and 2,529 faces, and the output contained no font paths, file hashes or URLs. The focused native tests used Node.js 22.16.0 in the available environment; the complete repository `npm run verify` under required Node.js 26.14.0 has not yet been run on Linux.

See the [Fontconfig Developers Reference](https://fontconfig.pages.freedesktop.org/fontconfig/fontconfig-devel/) and [Fontconfig user documentation](https://www.freedesktop.org/software/fontconfig/fontconfig-user.html).

Every provider must return the same normalised list of family and face records, preserving original family names, PostScript names, style names, language metadata and variation axes where the platform exposes them. Discovery must not require internet access.

Do not shell out to a cloud API, Microsoft 365, a font marketplace or a third-party font service. Avoid scanning arbitrary user files as though they were installed system fonts.

## Microsoft family coverage

The adapter and test matrix should cover the Microsoft Windows 11 and Office family inventories, including the Office/document core (Aptos, Calibri, Cambria, Arial, Times New Roman, Courier New), interface and code families (Segoe UI, Segoe UI Variable, Segoe Fluent Icons, Segoe UI Emoji, Cascadia Code, Consolas), and script-specific families such as Microsoft YaHei, Microsoft JhengHei, Meiryo, Yu Mincho, Malgun Gothic, Batang, Gulim and Nirmala UI.

These names are test cases, not guaranteed installed fonts. The runtime must only show a system face if it is actually present and usable on that computer. The Windows and Office cloud inventories are separate; cloud-only fonts must not trigger a download or sign-in prompt.

## Preview behaviour

- A system-font preview refers to the installed family/face by its exact OS-reported name.
- The OS text renderer performs local rendering; Type Preview does not load font binaries from a URL.
- A missing face is reported clearly. It must never silently fetch or install it.
- Preview should show when a substitute is being used and preserve the original requested family in document metadata.
- For document layout, fallback must be measured and may cause reflow; never claim a substitute is pixel-identical without regression tests.
- Variable axes and named instances must come from the actual installed face metadata, not from hard-coded family assumptions.
- Glyph coverage and shaping must be checked for the actual specimen text and script.

## Licence boundaries

Using an installed font for local rendering is different from redistributing its binary or embedding it inside Brightdesk. Microsoft states that Windows-supplied font files generally may not be redistributed, converted or embedded in applications without extended rights. Document embedding is a separate case and must respect the font's embedding flags and applicable licence.

Therefore:
- Never copy Microsoft font files from Windows or Office into Brightdesk repositories, installers, web assets or product bundles.
- Never convert them into WOFF/WOFF2 for Brightdesk distribution.
- Only embed fonts in documents when the font's licence and OpenType embedding flags permit that document use.
- Do not infer app-embedding permission from document-embedding permission.
- Open fallback fonts remain separate Brightdesk-Fonts catalogue assets and require their own source, licence, checksum and approval.

## Offline and privacy requirements

- Discovery and preview work fully offline.
- No hosted font-preview service, HTTP listener, remote font catalogue, font CDN, cloud cache or remote subset endpoint.
- Do not upload document text, specimen text, font metadata or font files.
- Do not auto-install fonts or alter operating-system font settings.

## Acceptance tests

The latest consuming-repository exact-head acceptance on Node.js 26.14.0 passed all three platform builds and live tests: Linux Fontconfig, macOS Core Text and Windows DirectWrite. The Suite native matrix [#49207948991](https://github.com/conz20/Brightdesk-suite/actions/runs/49207948991) and Pages native matrix [#49211576925](https://github.com/conz20/Brightdesk-Pages/actions/runs/49211576925) each built and staged the platform helper, exercised it through the trusted host adapter and ran the matching native collector tests. Checks cover valid OS metadata and the absence of font paths, file hashes and remote URLs. Separately, Suite's macOS universal installer/resource verification [#49207949065](https://github.com/conz20/Brightdesk-suite/actions/runs/49207949065) confirmed the helper inside the packaged app with both `arm64` and `x86_64` slices. Type Preview's own quality and matrix jobs remain blocked before runner assignment (`runner_id: 0`, zero steps), so no test command ran in those private-repository jobs. This is distinct from the successful public consuming-repository acceptance above. The Pages standalone installer matrix has not yet produced artifacts; no installed-app GUI, save/reopen or cross-platform visual-rendering acceptance is claimed.

Remaining acceptance work:
- Resolve the Type Preview private-repository runner-allocation issue so its own quality and native matrix can produce traceable exact-head CI results. The native source has independently passed public consuming-repository build/live acceptance.
- Build the standalone Pages Windows, macOS and Linux installer artifacts and verify the helper is present inside each packaged app; verify both macOS universal architecture slices.
- Complete real installed-app launch, local font-menu, preview, document save/reopen and offline-mode checks on Windows, macOS and Linux.
- Verify the Microsoft core family set only when each exact family is actually installed on the host; never invent absent families.
- Continue coverage for regular, italic, bold, bold italic, semilight, condensed and variable instances where present.
- Verify variation axes, face names and glyph coverage from actual OS metadata.
- Verify unavailable Microsoft cloud fonts never trigger a download, login or network request.
- Keep system-font records free of Brightdesk asset paths, checksums, remote URLs and redistribution claims.
- Keep document embedding checks separate from application-bundling checks.
