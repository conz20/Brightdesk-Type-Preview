# Brightdesk Type Preview — Architecture

**Status:** Proposed design for review. No runtime implementation is present yet.

## 1. Design goals

1. Provide one reusable preview contract for all ten products.
2. Resolve font files and metadata locally, without external requests.
3. Keep font ownership and licensing in Brightdesk-Fonts.
4. Keep shared preview UI in Brightdesk-Design-System and product-specific workflows in their respective product repositories.
5. Preserve Windows, macOS and Linux support without introducing an unnecessary native dependency.
6. Validate untrusted font input and bound CPU, memory, file size and cache use.

## 2. Intended local flow

```text
Brightdesk product
    │
    ├── Shared preview controls (Brightdesk-Design-System)
    │
    └── Versioned preview API (Brightdesk-Type-Preview)
             │
             ├── Validate request and resource limits
             ├── Resolve approved local font metadata/assets
             │       └── Brightdesk-Fonts
             ├── Select a supported local rendering adapter
             ├── Generate specimen / comparison output
             └── Optional bounded, device-local cache
```

The preview API should run in-process or in an appropriately isolated local worker. It must not start a network server, open a listening port, or depend on Brightdesk-Services. Any future process boundary must use a documented local IPC contract and must not expose a customer network endpoint.

## 3. Ownership and dependency direction

- **Brightdesk-Fonts** is authoritative for font identity, source provenance, font version, file hashes, script coverage and licence/redistribution records.
- The font metadata hand-off must map each individual file to a concrete face: style, numeric weight and italic/oblique state, with optional variable-font axis tags and min/default/max values. A family-level list of available styles is not enough to select the correct file for a preview. Static-face requests must resolve to the correct registered file; variable-face requests must validate against the declared axis ranges. Do not guess missing face metadata.
- **Brightdesk-Type-Preview** owns preview request/result contracts, local resolution adapters, preview generation and preview-specific validation.
- **Brightdesk-Design-System** owns shared controls such as font family/style selectors, sample text inputs, weight controls and comparison layouts. It must not duplicate the rendering engine.
- **Brightdesk-Engine** may provide native parsing/rendering primitives only after a benchmark and compatibility review justify them. Keep the first implementation simple.
- **Each product** owns where and how typography controls appear in its workflow. It must consume the common contract rather than implement a separate generator.

Avoid dependency cycles. The initial integration should be one product behind an adapter, followed by contract tests before wider adoption.

## 4. Preview contract — candidate shape

The first API should be small and versioned. The following fields are a design proposal, not an implemented or frozen interface.

### Request

- API version.
- Stable local font identifier.
- Specimen text, supplied locally by the product or user.
- Requested family/style/weight and supported variable-font axis values.
- Requested display size and layout constraints.
- Output mode (live text or generated preview), once the renderer decision is made.

### Result

- Resolved font identity and actual style/weight used.
- Preview payload or local render handle.
- Fallback/missing-glyph information where detectable.
- Non-fatal warnings for unsupported axes or unavailable styles.
- A typed error for invalid requests, missing fonts, malformed font files, unsupported formats or resource-limit rejection.

The API must not return remote URLs or require a server-side identifier. Do not persist specimen text in diagnostic logs.

## 5. Rendering strategy decision

Do not select a renderer or output format by assumption. Compare at least:

- Live text rendering through the existing Electron/browser rendering path.
- Generated raster/vector specimens where static previews or thumbnails are genuinely needed.
- Existing supported platform font facilities, including behaviour differences across Windows, macOS and Linux.

Evaluate fidelity, supported font formats, variable-font support, shaping/complex-script coverage, accessibility, memory use, startup cost, licensing, maintenance, native packaging impact and offline behaviour.

Prefer live text where it provides the required preview without generating files. Add a generated-image path only for a real use case such as persistent thumbnails, export or side-by-side gallery performance. Record the selected approach in a decision record before implementation.

## 6. Local cache rules

Caching is optional and must not become a correctness dependency.

- Cache only derived preview output, never the original customer document.
- Cache entries must be device-local, bounded by size and age, and safe to delete.
- Key entries using a digest of the font-file content plus renderer/API version and all rendering options that affect output.
- Do not store raw specimen text in logs or metadata; use a digest where a cache key needs to distinguish samples.
- A cache miss, corruption or full cache must fall back to safe regeneration or no-cache rendering.
- Never sync preview caches through Brightdesk-Services.

## 7. Safety and failure handling

- Accept only known local font sources; do not fetch fonts from arbitrary URLs.
- Verify file type, file identity and configured file-size limits before parsing.
- Reject malformed, unsupported or corrupted fonts without crashing the host product.
- Bound parser/rendering work and handle cancellation where supported.
- Keep errors typed and safe to display; never include customer sample text or document content in telemetry because telemetry is prohibited.
- Do not execute embedded code or invoke external applications to render a font.
- Preserve existing fonts, documents and customer settings. Preview cleanup may remove only its own generated cache files.

## 8. Rollout

1. Review this ownership and offline architecture.
2. Agree the font metadata hand-off with Brightdesk-Fonts.
3. Benchmark candidate renderers and record the decision.
4. Define the versioned API and write contract tests first.
5. Implement one local preview path and run focused tests.
6. Verify Node.js 24.22.2 and supported platform behaviour.
7. Integrate one consumer behind an adapter; do not migrate all ten products at once.
8. Add shared UI and expand to the remaining products only after consumer contract tests pass.
