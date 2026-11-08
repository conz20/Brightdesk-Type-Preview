# Brightdesk Type Preview

Shared, local-first typography preview contracts and font-face resolution for the ten Brightdesk products.

> **Status:** First executable contract implementation on a review branch. Product UI integration, on-screen runtime rendering and cross-platform visual verification are not yet complete.

## First implementation milestone

- Resolve the exact local font file from explicit per-file face metadata.
- Select static faces by style and numeric weight, or variable faces through declared OpenType axis ranges.
- Return explicit style/weight fallback warnings instead of silently guessing.
- Validate requested axes, specimen length and preview size before handing a renderer-neutral model to an Electron product.
- Escape family names before placing them in a CSS font-family string.
- Use the existing local Electron renderer for live text previews; no generated-image service or native dependency is introduced.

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
| **Brightdesk-Type-Preview** | Preview contracts, local font-face selection, preview model and preview-specific tests |
| Brightdesk-Design-System | Shared preview controls and typography UI components |
| Brightdesk-Engine | Native primitives only after a measured need and separate review |
| Ten product repositories | Product-specific placement and workflows; no competing preview generator |
| Brightdesk-Services | Optional owner-operated infrastructure; never a customer preview dependency |

## Font metadata contract

Every consumed font file must include face-level style, numeric weight, italic/oblique flags and declared variable axes. Family-level style lists are not sufficient to select a real file. See [docs/font-face-metadata.md](docs/font-face-metadata.md). This is a consumer contract proposal pending adoption by Brightdesk-Fonts; the current Fonts PR schema does not yet expose those face fields.

## Microsoft and locally installed fonts

The current executable API resolves approved Brightdesk-bundled font records. Cross-platform discovery and preview of fonts already installed by Windows, macOS or Linux is a separate next milestone, specified in [docs/system-font-discovery.md](docs/system-font-discovery.md). Microsoft Windows and Office font families must be supported when present locally, but their font binaries must not be copied into Brightdesk or fetched from Office cloud fonts. The runtime must remain offline.

## API

```js
import { createPreviewModel, resolveFontFace } from 'brightdesk-type-preview';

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
```

The API validates metadata and returns a renderer-neutral model; it does not load or parse font binaries. The consuming product must resolve the returned local asset path through its trusted installed-font catalogue after Brightdesk-Fonts verification. Missing face metadata, unsupported axes, malformed axis ranges and out-of-range requests fail closed.

## Toolchain and verification

Use Node.js **24.22.2**. Run `npm run verify` for the exact runtime check, syntax validation and tests. No third-party dependencies are required. No font files are included or redistributed by this repository.

## Current implementation limits

The resolver and preview-model contract have focused unit tests. They do not yet prove browser rendering, visual fidelity, complex-script shaping, missing-glyph behaviour, accessibility or Windows/macOS/Linux parity. One product must consume the API behind a narrow adapter and pass contract/runtime tests before expanding to the other nine.
