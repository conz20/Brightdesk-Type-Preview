# Per-file font-face metadata contract

**Contract status:** Synchronized with Brightdesk-Fonts catalogue contract v1. Brightdesk-Fonts PR #1 was merged into `main` on 11 November 2026; the canonical schema and face-metadata contract are now on the upstream default branch.

Canonical source: [Brightdesk-Fonts face metadata contract](https://github.com/conz20/Brightdesk-Fonts/blob/main/docs/font-face-metadata.md) and [catalogue schema](https://github.com/conz20/Brightdesk-Fonts/blob/main/catalogue.schema.json).

**Catalogue status (14 December 2026):** [Brightdesk-Fonts `catalogue/fonts.json`](https://github.com/conz20/Brightdesk-Fonts/blob/main/catalogue/fonts.json) contains eight family records on `main`, including Archivo, Geist Mono and Carter One. The two variable faces declare their exact OpenType axes; Carter One is a static Regular face at weight 400 with the Reserved Font Names `Carter` and `Carter One`. The [ArtCraft font intake record](https://github.com/conz20/Brightdesk-Fonts/blob/main/docs/artcraft-font-intake-2026-12-14.md) and [Carter One intake record](https://github.com/conz20/Brightdesk-Fonts/blob/main/docs/carter-one-font-intake-2026-12-14.md) record their pinned sources, file hashes, exact face metadata and full licence texts. Catalogue presence is not customer-release approval. [Brightdesk-Fonts `main`](https://github.com/conz20/Brightdesk-Fonts/blob/main/catalogue/font-details.json) now contains the generated `catalogue/font-details.json` companion file, containing exact full names, PostScript names, script coverage and Reserved Font Names for the current seed catalogue. Type Preview consumes `catalogue/fonts.json` together with this matching details file. The generator and metadata hand-off were merged in Fonts PR #17; exact-head CI could not run because GitHub did not allocate a runner.

[Brightdesk-Fonts PR #3](https://github.com/conz20/Brightdesk-Fonts/pull/3) is a separate draft follow-up for stricter metadata and portable asset-path validation. It remains unmerged, so its proposed changes must not be described as part of the upstream `main` contract.

Type Preview must select a concrete font file, not infer a face from a family-level list of styles. Every file record consumed by this API therefore includes explicit `face` metadata:

```json
{
  "id": "sample-sans",
  "family": "Sample Sans",
  "files": [
    {
      "path": "assets/fonts/sample-sans-variable.woff2",
      "format": "woff2",
      "sha256": "<64-character lowercase SHA-256>",
      "face": {
        "id": "sample-sans-variable-normal",
        "style": "normal",
        "weight": 400,
        "italic": false,
        "oblique": false,
        "axes": [
          { "tag": "wght", "min": 100, "default": 400, "max": 900 },
          { "tag": "wdth", "min": 75, "default": 100, "max": 125 }
        ]
      }
    }
  ]
}
```

## Field rules

- `face.id`: stable, lowercase kebab-case identifier, unique within the family.
- `face.style`: exactly `normal`, `italic` or `oblique`.
- `face.weight`: integer from 1 to 1000 describing the static face weight or variable face default.
- `face.italic` and `face.oblique`: explicit booleans; they must agree with `face.style` and cannot both be true.
- `face.axes`: a required array, empty for a static face. Each axis has a unique four-character OpenType tag plus finite `min`, `default` and `max` values, with `min <= default <= max`.
- The canonical Fonts schema requires a face object on every font file, constrains style/flag combinations and weight range, and the Fonts verifier additionally checks unique face IDs and axis tags plus the `wght` default/weight match.
- The `wght` axis controls the requested numeric weight when present. Other requested axes must be declared by the selected face and stay inside their declared range.
- `path`, `format` and `sha256` remain the asset identity/integrity fields owned by Brightdesk-Fonts. Type Preview does not replace the Font catalogue, licence verifier or binary integrity checker.

A missing or contradictory face record is rejected. The resolver does not guess which file is regular, bold, italic or variable. If the requested style is absent, the API returns an explicit warning when it uses a normal face fallback. If a static weight is unavailable, it selects the nearest declared face and returns an explicit weight-fallback warning.

## Consumer boundary

`resolveFontFace` validates metadata and chooses a record. It does not open, parse, install or verify the font file. The consuming product must obtain the file from its trusted local installation/catalogue path after the Brightdesk-Fonts verifier has approved its provenance, licence, redistribution and checksum. No URL is accepted and no network operation is performed.
