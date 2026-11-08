# Brightdesk Type Preview

Shared, local-first typography preview contracts and font-face resolution for the ten Brightdesk products.

> **Status:** Executable font-face resolution, preview-model validation, system-font metadata normalisation and a common local-adapter entry point are on a review branch. Native OS collectors, product UI integration, on-screen runtime rendering and cross-platform visual verification are not yet complete.

## Current implementation

- Resolve the exact local font file from explicit per-file face metadata.
- Select static faces by style and numeric weight, or variable faces through declared OpenType axis ranges.
- Return explicit style/weight fallback warnings instead of silently guessing.
- Validate requested axes, specimen length and preview size before handing a renderer-neutral model to an Electron product.
- Escape family names before placing them in a CSS font-family string.
- Run a supplied local DirectWrite, CoreText or Fontconfig adapter through one validated discovery entry point.
- Normalise family and face metadata returned by local platform adapters.
- Preserve duplicate installed family records and exact OS-reported names.
- Keep operating-system fonts separate from Brightdesk-bundled fonts; reject file paths, checksums and URLs in system-font records.
- Use the existing local Electron renderer for live text previews; no generated-image service or native dependency is introduced by this repository.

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

The executable system-font API exports `discoverSystemFonts`, `normalizeSystemFontCollection` and `findSystemFontFamilies`. The discovery entry point invokes a supplied local native adapter; the normaliser validates and labels the returned records, and lookup preserves duplicate family records and exact OS names. The actual DirectWrite, CoreText and Fontconfig collector implementations are still outstanding, so live operating-system enumeration is not yet available. See [docs/system-font-discovery.md](docs/system-font-discovery.md).

## API

```js
import {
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

// The supplied adapter must use the platform's local font API.
const systemFonts = await discoverSystemFonts({
  platform: 'windows',
  provider: 'windows-directwrite',
  async enumerate() {
    return { families: nativeFontFamilies };
  }
});

const segoeFaces = findSystemFontFamilies(systemFonts, 'Segoe UI');
```

The bundled-font API validates metadata and returns a renderer-neutral model; it does not load or parse font binaries. The system-font API invokes only the supplied adapter, validates its returned metadata, and does not itself open font files, install fonts or make network requests. Native adapter implementations must use the OS font APIs and remain local/offline.

## Toolchain and verification

Use Node.js **24.22.2**. Run `npm run verify` for the exact runtime check, syntax validation and tests. No third-party dependencies are required. No font files are included or redistributed by this repository.

## Current implementation limits

The adapter orchestration, normalisation and lookup have focused unit tests, but no real DirectWrite, CoreText or Fontconfig collector is included yet. The current tests do not prove browser rendering, visual fidelity, complex-script shaping, missing-glyph behaviour, accessibility or Windows/macOS/Linux parity. A native provider must be implemented and exercised on each supported OS before Type Preview can claim to enumerate installed fonts. One product must then consume the API behind a narrow adapter and pass contract/runtime tests before expanding to the other nine.
