# Brightdesk Type Preview

For the portfolio-level division of responsibility around local media, background work and shared resource boundaries, see the [Brightdesk repository hand-off map](https://github.com/conz20/Brightdesk-suite/blob/main/docs/architecture/REPOSITORY_HANDOFF_MAP.md). This repository retains the specific ownership and release rules described here.

Shared, local-first typography preview contracts and font-face resolution for the ten approved Brightdesk products: Pages, Sheets, Decks, Notes, Database, Forms, Lists, Planner, To Do and Workspace.

> **Reviewed: 14 December 2026.** The local font-face resolution and preview foundation was merged to `main` through [PR #2](https://github.com/conz20/Brightdesk-Type-Preview/pull/2) on 13 November 2026. The shared local font-catalogue adapter was merged through [PR #5](https://github.com/conz20/Brightdesk-Type-Preview/pull/5) as commit [`b7cdf9f`](https://github.com/conz20/Brightdesk-Type-Preview/commit/b7cdf9f457ce67cf0cc9c234399f7a3ed1fbc5f8). This is internal engineering infrastructure, not an eleventh customer product. Product UI integration, native helper packaging and visual/accessibility acceptance remain outstanding.

> **Baseline CI:** On 2 December 2026, the pre-upgrade main commit `8c66edd49d1d464d4f038aed9e0c990858a79ccd` passed GitHub Actions run [#46796988905](https://github.com/conz20/Brightdesk-Type-Preview/actions/runs/46796988905) using Node.js 26.13.1. This is historical baseline evidence only; it does not prove later commits. Use the [live Actions page](https://github.com/conz20/Brightdesk-Type-Preview/actions/workflows/quality.yml) to verify each exact revision.

## What this repository does

Brightdesk Type Preview provides the shared local contract for selecting a real font face and preparing typography settings for a product's existing local renderer.

It currently provides:

- A renderer-neutral preview model for specimen text, display size, family, style, numeric weight and variable-font axes.
- Per-file face validation, including a stable face ID, style, weight, italic/oblique flags and declared OpenType axis ranges.
- Static-face selection and variable-face resolution, with explicit style and weight fallback warnings.
- Validation of requested axis values, specimen length, preview size, supported file formats, SHA-256 metadata and contained local asset paths.
- Safe CSS family-name escaping before a preview model is returned.
- A shared normalisation and lookup API for locally installed operating-system font metadata.
- Secure orchestration for supplied native helpers, including trusted-resource-path checks, execution without a shell, bounded runtime/output and strict validation of returned metadata.
- Native system-font collectors for Windows DirectWrite, macOS Core Text and Linux Fontconfig.

The product uses the existing local Electron renderer to display live text. Type Preview itself does not rasterise specimens, export preview images, start a server or provide a remote rendering service.

## Current implementation

### Font-face resolution and preview model

The public API exports:

- `resolveFontFace(fontRecord, options)`
- `createPreviewModel({ font, text, sizePx, style, weight, axes })`

The resolver selects a concrete file record using explicit per-file metadata. It does not guess a face from a family-level list of styles. Variable axes must be declared and requested values must remain inside their declared ranges.

The preview model returns the resolved font/face identity, local asset path, specimen text and size, CSS settings, axis settings and any fallback warnings. It does not open, parse, install or verify font binaries. The consuming product must load the file from a trusted local catalogue/installation path after Brightdesk-Fonts has verified the file and its licence.

### Installed system fonts

The system-font API exports:

- `discoverSystemFonts(adapter)`
- `normalizeSystemFontCollection(input)`
- `findSystemFontFamilies(collection, familyName)`
- `createMacOSCoreTextAdapter(options)`
- `createLinuxFontconfigAdapter(options)`
- `createWindowsDirectWriteAdapter(options)`

The native collectors use the operating system's local font facilities:

| Platform | Native collector | Current acceptance status |
| --- | --- | --- |
| macOS | Core Text | Historical owner-Mac release build and three live native acceptance tests passed; current merge commit still needs its exact-head workflow result |
| Linux | Fontconfig | Historical Debian GNU/Linux 13 release build and three collector tests passed; the focused native run used Node.js 22.16.0, so full verification with Node.js 26.14.0 remains pending |
| Windows | DirectWrite | Native source and integration test harness are present; Windows SDK build and live runtime acceptance remain pending |

System-font records expose family and face metadata only. They do not expose font file paths, URLs, binaries or checksums. Duplicate family records and exact operating-system names are preserved.

See [docs/system-font-discovery.md](docs/system-font-discovery.md) and the platform-specific READMEs under [native/](native/).

## Font catalogue hand-off

[Brightdesk-Fonts PR #1](https://github.com/conz20/Brightdesk-Fonts/pull/1), which introduced the licence-aware catalogue and per-file face metadata contract, was merged into [Brightdesk-Fonts `main`](https://github.com/conz20/Brightdesk-Fonts/tree/main) on 11 November 2026. The canonical contract and schema are now on that repository's default branch:

- [Brightdesk-Fonts face metadata contract](https://github.com/conz20/Brightdesk-Fonts/blob/main/docs/font-face-metadata.md)
- [Brightdesk-Fonts catalogue schema](https://github.com/conz20/Brightdesk-Fonts/blob/main/catalogue.schema.json)
- [Brightdesk-Fonts current catalogue](https://github.com/conz20/Brightdesk-Fonts/blob/main/catalogue/fonts.json)

As verified on 14 December 2026, Brightdesk-Fonts `main` contains eight seed catalogue family records. The catalogue includes the six Google-origin families Inter, Roboto, Open Sans, IBM Plex Sans, Playfair Display and Carter One, plus ArtCraft-sourced Archivo and Geist Mono with original variable-font binaries, per-file face and axis metadata, SHA-256 values, provenance and complete SIL Open Font License 1.1 texts. Archivo exposes `wght` 100–900 (default 600) and `wdth` 62–125 (default 100); Geist Mono exposes `wght` 100–900 (default 400). See the [Google Fonts intake](https://github.com/conz20/Brightdesk-Fonts/blob/main/docs/google-fonts-intake.md) and [Archivo and Geist Mono intake record](https://github.com/conz20/Brightdesk-Fonts/blob/main/docs/artcraft-font-intake-2026-12-14.md). The shared adapter consumes `catalogue/fonts.json` and `catalogue/font-details.json`; the matching metadata and generator are now on Brightdesk-Fonts `main` via [PR #17](https://github.com/conz20/Brightdesk-Fonts/pull/17). The adapter marks a family usable only when the host confirms its exact local package ID is installed; otherwise it remains visible as `download-required`. Catalogue presence is not release approval: Type Preview consumes metadata only, does not bundle binaries, and products must still use the exact verified local package and pass the normal release gates.

[Brightdesk-Fonts PR #3](https://github.com/conz20/Brightdesk-Fonts/pull/3) is a separate draft follow-up for stricter metadata and portable asset-path validation. Its exact-head Node.js 26.13.1 workflow reported 21 passing tests, but the PR remains unmerged. Those changes are not represented as part of Brightdesk-Fonts `main` yet.

This repository keeps a local copy of the face contract in [docs/font-face-metadata.md](docs/font-face-metadata.md). Brightdesk-Fonts remains authoritative for font identity, asset paths, checksums, provenance and licence evidence.

## API example

The `fontRecord` below must come from the trusted, locally available Brightdesk-Fonts catalogue after that catalogue and its assets have passed verification.

```js
import {
  createPreviewModel,
  resolveFontFace
} from 'brightdesk-type-preview';

const options = {
  style: 'normal',
  weight: 650,
  axes: { wdth: 95 }
};

const resolved = resolveFontFace(fontRecord, options);

const preview = createPreviewModel({
  font: fontRecord,
  text: 'Brightdesk typography preview',
  sizePx: 32,
  ...options
});

// Apply preview.css and preview.specimen using the product's
// existing local renderer. Type Preview does not render remotely.
```

For system-font discovery, pass the platform adapter created for the trusted, packaged native helper:

```js
import {
  createMacOSCoreTextAdapter,
  discoverSystemFonts,
  findSystemFontFamilies
} from 'brightdesk-type-preview';

const adapter = createMacOSCoreTextAdapter({
  executablePath: bundledHelperPath,
  trustedResourceRoot: bundledNativeRoot
});

const installedFonts = await discoverSystemFonts(adapter);
const aptosFaces = findSystemFontFamilies(installedFonts, 'Aptos');
```

Linux and Windows use the corresponding `createLinuxFontconfigAdapter` and `createWindowsDirectWriteAdapter` exports. The absolute helper paths must come from the product's trusted application-resource layout.

## Toolchain and commands

Use **Node.js 26.14.0**. The package is version **0.1.0** and marked private; it is not a public npm package.

Run from the repository root:

```sh
npm ci --no-audit --no-fund
npm run check:node
npm run check
npm test
npm run verify
```

Platform-specific native checks:

```sh
# macOS — Core Text
npm run native:build:macos
npm run native:test:macos

# Linux — Fontconfig
npm run native:build:linux
npm run native:test:linux

# Windows — DirectWrite (builds with CMake/Visual Studio, then tests)
npm run native:test:windows
```

The routine [quality workflow](.github/workflows/quality.yml) runs on GitHub-hosted Ubuntu with read-only `contents: read` permission, immutable action pins, Node.js 26.14.0 and no persisted checkout credentials. It runs `npm run verify` for the JavaScript contracts and adapter tests. A separate [manual Core Text workflow](.github/workflows/coretext-smoke.yml) is available for macOS helper builds and native acceptance; it runs only when manually dispatched and is not part of routine pull-request or push checks. Neither workflow by itself proves Windows native acceptance.

## Verification status

The following results are historical local evidence recorded in PR #2. They do not establish that the later merge commit or current `main` head has passed:

| Check | Recorded result | Still required |
| --- | --- | --- |
| JavaScript contract suite | 40 tests passed on an owner Mac with Node.js 26.13.1 | Re-run on the exact current `main` commit through the quality workflow |
| macOS Core Text | Release build and all three live native acceptance tests passed on an owner Mac | Exact-current-commit CI evidence |
| Linux Fontconfig | Release build and all three collector tests passed on Debian GNU/Linux 13 with Fontconfig 2.15.0 | Full `npm run verify` under Node.js 26.14.0 |
| Windows DirectWrite | Native source and test harness are present | Windows SDK build and live runtime acceptance |
| Product rendering | Renderer-neutral model is implemented | Real product integration, visual/browser checks and platform rendering comparison |
| Accessibility | Requirements are documented | Keyboard, screen-reader, high-contrast and scaling acceptance in the consuming product |

The current merge-commit workflow run is linked at the top of this README. It was queued at the last check, so no green result is claimed. A successful historical test run must never be described as a pass for a later commit.

## Remaining work

1. Obtain a successful quality workflow result for the current `main` head.
2. Complete Linux verification with Node.js 26.14.0.
3. Build and run DirectWrite on a real supported Windows SDK/runtime environment.
4. Package the approved native helpers into Brightdesk's trusted application-resource layout.
5. Integrate one product behind a narrow adapter and pass consumer contract tests before expanding to the other nine.
6. Complete visual, browser, accessibility, multilingual shaping, missing-glyph and cross-platform rendering acceptance.

## Permanent customer and privacy boundaries

- Previewing uses fonts already installed locally or fonts approved for official Brightdesk distribution. It must remain usable offline.
- Never upload specimen text, document content, font files or preview output.
- No hosted preview server, local network listener, third-party font API, remote rendering, remote font catalogue, cloud cache or Brightdesk-Services runtime dependency.
- No customer accounts, sign-in, profiles, subscriptions, telemetry, analytics or advertising.
- Do not inspect, rewrite or migrate customer documents to generate previews.
- Microsoft Windows and Office fonts are supported only when installed locally. Do not copy Microsoft font binaries into Brightdesk or fetch Office cloud fonts.
- This repository does not bundle or redistribute font binaries. Brightdesk-Fonts owns the catalogue, provenance, licence and integrity evidence.
- The only permitted customer-facing internet activity remains official Brightdesk Suite/product updates and official Brightdesk-controlled language-resource updates.

## Repository boundaries

| Repository | Responsibility |
| --- | --- |
| Brightdesk-Fonts | Authoritative font catalogue, font assets, provenance, checksums and licence/redistribution evidence |
| **Brightdesk-Type-Preview** | Preview contracts, local face resolution, system-font metadata adapters, preview model and preview-specific tests |
| Brightdesk-Design-System | Shared typography-preview controls and visual components |
| Brightdesk-Engine | Native primitives only when a measured requirement and separate review justify them |
| Ten approved product repositories | Product-specific placement and workflows; no competing preview engine |
| Brightdesk-Services | Optional owner-operated infrastructure; never a customer preview dependency |


## Development runtime

Brightdesk Type Preview uses Node.js **26.14.0 LTS** for local validation and GitHub-hosted CI. The actual type-preview feature remains local/offline and does not rely on a hosted preview service.

## Project #4 activity notifications

This repository's GitHub Actions workflow can send a minimal activity notification to the Brightdesk Project #4 monitor in `Brightdesk-Assets`. It covers approved repository activity events, including issues, pull requests, reviews, checks, releases and completed workflows. The sender runs on GitHub-hosted runners with read-only `GITHUB_TOKEN` permissions and uses the separate `BRIGHTDESK_PROJECT4_DISPATCH_TOKEN` secret only to notify `Brightdesk-Assets`. Payloads contain the approved repository name and activity category, not issue or pull-request text, commit messages, file paths, check output, artifacts or customer content.

This is maintainer-only automation, not a customer-facing feature or runtime dependency. Delivery remains inactive until the owner configures the dispatch secret and verifies an end-to-end event.
