# Per-file font-face metadata contract

**Contract status:** Synchronized with the Brightdesk-Fonts catalogue v1 face contract on upstream PR #1 branch commit `6b8bfa5e1d6eac7aa1d28697fc59a13b358331f3`. The Fonts PR remains open, draft and unmerged; this is a cross-PR hand-off, not a claim that the catalogue contract is on `main` yet.

Canonical source: [Brightdesk-Fonts face metadata contract](https://github.com/conz20/Brightdesk-Fonts/blob/6b8bfa5e1d6eac7aa1d28697fc59a13b358331f3/docs/font-face-metadata.md) and [catalogue schema](https://github.com/conz20/Brightdesk-Fonts/blob/6b8bfa5e1d6eac7aa1d28697fc59a13b358331f3/catalogue.schema.json).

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
