# Offline preview and resource-limit review

**Reviewed source:** `storytold/artcraft`, tag `artcraft-v0.41.1`, commit `07ebde1454d4bc99f0d9add90618fb4d871f6b1d`.

## Brightdesk Type Preview remains local

Brightdesk-Type-Preview resolves font faces from trusted local catalogue metadata and locally installed operating-system fonts. The Brightdesk renderer displays the specimen text. The preview feature must not start a server, fetch font files from a third-party host or upload specimen text.

## Upstream font picker assessment

The ArtCraft video-editor font picker is located under `frontend/libs/components/video-editor/src/lib/components/ui/font-picker.tsx`. It is tied to its editor's React state and associated font-loading workflow. The supporting Google Fonts path performs remote font discovery/loading and is unsuitable for Brightdesk's offline product contract.

No ArtCraft font-picker React component or remote font-loader was copied. Brightdesk already has per-file font-face selection, explicit variable-axis metadata, system-font discovery and local preview models. These Brightdesk components remain authoritative.

## Resource and content safeguards

- Resolve only a font file present in a trusted Brightdesk local catalogue or operating-system font inventory.
- Validate exact face metadata, style, weight and declared axis ranges before producing a preview model.
- Bound specimen length and preview parameters as required by the existing schema.
- Do not trust arbitrary paths or font metadata supplied by untrusted package content.
- Never fetch a missing font from Google Fonts or another third-party endpoint at runtime.
- The Type Preview helper does not install or verify font binaries; Brightdesk-Fonts owns exact-file provenance, licence and packaging validation.
- Do not send the specimen text to an external service.

## Status

No upstream preview component, hosted preview endpoint, external font lookup or remote font asset was imported. The current Brightdesk local preview implementation and its existing platform acceptance gates are unchanged.