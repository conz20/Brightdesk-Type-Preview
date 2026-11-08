# Local system-font discovery and Microsoft compatibility

**Status:** next implementation milestone; design contract only. The current Type Preview API resolves bundled Brightdesk font records. It does not yet enumerate operating-system fonts.

## Goal

Allow Brightdesk to use fonts already installed on the customer's computer, including Microsoft Windows and Office families, without copying those font files into Brightdesk, downloading cloud fonts or relying on a remote service.

The complete reference inventories are maintained in [Brightdesk-Fonts Microsoft font compatibility](https://github.com/conz20/Brightdesk-Fonts/blob/e1a206a4f4e06e17fe857bce9fc4b77dad1ad20d/docs/microsoft-font-compatibility.md).

## Two distinct font sources

Type Preview must keep these sources separate:

1. **Brightdesk-bundled fonts** — approved by Brightdesk-Fonts with a local asset path, checksum, provenance and licence evidence. Continue using the current per-file face metadata contract.
2. **Operating-system fonts** — discovered on the customer's own machine by a platform adapter. Store the exact family/face names and metadata returned by the OS. Do not invent an asset path or checksum, copy the binary into the Brightdesk catalogue, or claim Brightdesk owns the font.

A system-font record should identify its source explicitly, for example:

```json
{
  "source": "system",
  "provider": "windows-directwrite",
  "family": "Segoe UI Variable",
  "face": "Segoe UI Variable Text",
  "style": "normal",
  "weight": 400,
  "axes": [
    { "tag": "wght", "min": 300, "default": 400, "max": 700 }
  ]
}
```

This is an illustrative record only. The adapter must report real metadata; it must not assume these exact axes or values for every installed version.

## Platform discovery

- Windows: DirectWrite font collection and face APIs.
- macOS: CoreText font descriptor and collection APIs.
- Linux: Fontconfig discovery, with actual face metadata inspected before use.

The platform adapter should return a normalized list of family and face records, preserving original family names, PostScript names, style names, language metadata and variation axes where the platform exposes them. Discovery must not require internet access.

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

- Discover installed system fonts on Windows, macOS and Linux without network access.
- Preserve exact family/face names and identify duplicate family names with different faces.
- Test the Microsoft core family set when each family is installed; skip only when the host genuinely lacks that family, and report the missing coverage.
- Test regular, italic, bold, bold italic, semilight, condensed and variable instances where present.
- Verify variation axes and glyph coverage from actual face metadata.
- Verify unavailable Microsoft cloud fonts never trigger a download, login or network request.
- Verify system font records do not require Brightdesk asset paths, checksums or Brightdesk redistribution approval.
- Verify document embedding checks are separate from application-bundling checks.
- Run offline and airplane-mode preview tests.
