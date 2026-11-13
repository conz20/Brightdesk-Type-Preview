# Brightdesk Type Preview

Shared, local-first typography preview contracts and font-face resolution for the ten Brightdesk products.

> **Status:** The shared local font-face resolver, renderer-neutral preview model and Windows/macOS/Linux system-font discovery implementations are now included on `main`. This is an internal Brightdesk engineering component, not an eleventh customer product. Product UI integration, installer packaging and visual acceptance remain outstanding. Historical platform checks are documented below; verify CI against the exact `main` commit before treating the implementation as fully accepted.

## Current implementation

- Resolve the exact local font file from explicit per-file face metadata.
- Select static faces by style and numeric weight, or variable faces through declared OpenType axis ranges.
- Return explicit style/weight fallback warnings instead of silently guessing.
- Validate requested axes, specimen length and preview size before handing a renderer-neutral model to an Electron product.
- Escape family names before placing them in a CSS font-family string.
- Run a supplied local DirectWrite, CoreText or Fontconfig adapter through one validated discovery entry point.
- Include a native macOS Core Text command that enumerates available session fonts, excludes process-only font registrations, and emits the shared JSON contract.
- Include a native Linux Fontconfig command that enumerates configured system faces and emits the same JSON contract without returning file paths or hashes.
- Include a native Windows DirectWrite command that enumerates local system faces, excludes non-local/downloadable fonts, and reads variable-axis ranges/defaults where DirectWrite exposes them.
- Normalise family and face metadata returned by local platform adapters.
- Preserve duplicate installed family records and exact OS-reported names.
- Keep operating-system fonts separate from Brightdesk-bundled fonts; reject file paths, checksums and URLs in system-font records.
- Use the existing local Electron renderer for live text previews. The native collectors call the macOS Core Text frameworks, Linux system Fontconfig library or Windows DirectWrite APIs; no hosted font service or third-party font SDK is introduced.

## Permanent customer requirements

- Previewing uses fonts and metadata already installed or bundled through official Brightdesk distribution and works offline.
- No hosted preview server, local network listener, third-party font API, remote rendering, remote font catalogue, customer accounts, telemetry, cloud cache or Brightdesk-Services dependency.
- Never upload specimen text, document content, font files or preview output to a remote service.
- The only permitted customer-facing internet activity remains official Brightdesk Suite/product updates and official Brightdesk-controlled language-resource updates.
- Do not inspect, rewrite or migrate customer documents to generate previews.

## Repository boundaries

| Repository | Owns |
| --- | --- |
| Brightdesk-Fonts | Approved font catalogue, font assets, source provenance and authoritative licence/integrity records |
| **Brightdesk-Type-Preview** | Preview contracts, local font-face selection, system-font adapter contract and metadata normalisation, preview model and preview-specific tests |
| Brightdesk-Design-System | Shared preview controls and typography UI components |
| Brightdesk-Engine | Native primitives only after a measured need and separate review |
| Ten product repositories | Product-specific placement and workflows; no competing preview generator |
| Brightdesk-Services | Optional owner-operated infrastructure; never a customer preview dependency |

## Font metadata contract

Every consumed bundled font file must include face-level style, numeric weight, italic/oblique flags and declared variable axes. Family-level style lists are not sufficient to select a real file. See [docs/font-face-metadata.md](docs/font-face-metadata.md). The matching Brightdesk-Fonts schema and verifier are present on its upstream draft PR branch; the cross-repository contract is not yet merged into either repository's `main` branch.

## Microsoft and locally installed fonts

Microsoft Windows and Office font families must be supported when present locally, but their font binaries must not be copied into Brightdesk or fetched from Office cloud fonts. The runtime must remain offline.

The executable system-font API exports `discoverSystemFonts`, `normalizeSystemFontCollection` and `findSystemFontFamilies`. The macOS bridge also exports `createMacOSCoreTextAdapter`, which executes the packaged helper only from an explicitly trusted resources directory. The normaliser validates returned records, and lookup preserves duplicate family records and exact OS names. The Core Text helper has passed a real macOS release build and three live native acceptance tests on an owner Mac; adding it to the Suite and ten product packaging pipelines remains outstanding. The Linux Fontconfig helper has passed a native release build and all three collector integration tests on Debian GNU/Linux 13 with Fontconfig 2.15.0, discovering 424 families and 2,529 faces without returning font paths, hashes or URLs. The focused Linux native tests ran with Node.js 22.16.0 in the available environment; the complete Linux verification using the required Node.js 24.22.2 remains pending. Windows DirectWrite is present under [native/windows-font-discovery](native/windows-font-discovery/README.md), including its secure helper bridge and corrected test harness, but still needs a Windows SDK build and live runtime test. See [docs/system-font-discovery.md](docs/system-font-discovery.md).

## API

```js
import {
  createLinuxFontconfigAdapter,
  createMacOSCoreTextAdapter,
  createWindowsDirectWriteAdapter,
  createPreviewModel,
  discoverSystemFonts,
  findSystemFontFamilies,
  normalizeSystemFontCollection,
  resolveFontFace
} from 'brightdesk-type-preview';

const resolved = resolveFontFace(fontRecord, {
  style: 'normal',
  weight: 650,
  axes: { wdth: 95 }
});

const preview = createPreviewModel({
  font: fontRecord,
  text: 'Brightdesk typography preview',
  sizePx: 32,
  style: 'normal',
  weight: 650,
  axes: { wdth: 95 }
});

// These absolute paths come from the product's trusted app-resource layout.
const macAdapter = createMacOSCoreTextAdapter({
  executablePath: bundledHelperPath,
  trustedResourceRoot: bundledNativeRoot
});
const systemFonts = await discoverSystemFonts(macAdapter);
const aptosFaces = findSystemFontFamilies(systemFonts, 'Aptos');

// Linux uses the locally installed Fontconfig runtime library.
const linuxAdapter = createLinuxFontconfigAdapter({
  executablePath: bundledLinuxHelperPath,
  trustedResourceRoot: bundledLinuxNativeRoot
});
const linuxFonts = await discoverSystemFonts(linuxAdapter);

// Windows uses the local DirectWrite system font collection.
const windowsAdapter = createWindowsDirectWriteAdapter({
  executablePath: bundledWindowsHelperPath,
  trustedResourceRoot: bundledWindowsNativeRoot
});
const windowsFonts = await discoverSystemFonts(windowsAdapter);
```

The bundled-font API validates metadata and returns a renderer-neutral model; it does not load or parse font binaries. The system-font API invokes only the supplied adapter, validates its returned metadata, and does not itself open font files, install fonts or make network requests. Native adapter implementations must use the OS font APIs and remain local/offline.

## Toolchain and verification

Use Node.js **24.22.2**. Run `npm run verify` for the exact runtime check, syntax validation and JavaScript tests. On macOS, run `npm run native:test:macos` and `npm run native:build:macos` for Core Text. On Linux, run `npm run native:test:linux` and `npm run native:build:linux` for Fontconfig. On Windows, run `npm run native:test:windows` to build with CMake/Visual Studio and run the DirectWrite integration tests. No third-party package dependencies or font files are included or redistributed by this repository.

## Current implementation limits

The adapter orchestration, normalisation and lookup have a 40-test JavaScript suite; that full suite passed on macOS with Node.js 24.22.2. The macOS Core Text collector release build and all three live native acceptance tests also passed on a Mac. The Linux Fontconfig collector builds cleanly with warnings-as-errors on Debian GNU/Linux 13, and all three live collector integration tests pass; the helper discovered 424 families and 2,529 faces. The focused Linux native tests used Node.js 22.16.0 because that is the available Linux environment, so the complete `npm run verify` using the required Node.js 24.22.2 remains outstanding on Linux. The Windows DirectWrite C++ source and corrected test harness are present, but no Windows SDK build or runtime test has been performed. The current tests do not prove browser rendering, visual fidelity, complex-script shaping, missing-glyph behaviour, accessibility or Windows/macOS/Linux parity. Product helper packaging and UI integration are also outstanding.


## Architecture and acceptance gates

See [docs/architecture.md](docs/architecture.md) for component responsibilities and local data flow, and [docs/validation-plan.md](docs/validation-plan.md) for platform evidence and remaining release gates.
