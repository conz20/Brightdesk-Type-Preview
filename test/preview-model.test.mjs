import test from 'node:test';
import assert from 'node:assert/strict';
import { createPreviewModel, resolveFontFace } from '../src/preview-model.mjs';

const font = {
  id: 'sample-sans',
  family: 'Sample Sans',
  files: [
    { path: 'assets/fonts/sample-regular.woff2', format: 'woff2', sha256: 'a'.repeat(64), face: { id: 'regular', style: 'normal', weight: 400, italic: false, oblique: false, axes: [] } },
    { path: 'assets/fonts/sample-bold.woff2', format: 'woff2', sha256: 'b'.repeat(64), face: { id: 'bold', style: 'normal', weight: 700, italic: false, oblique: false, axes: [] } },
    { path: 'assets/fonts/sample-variable.woff2', format: 'woff2', sha256: 'c'.repeat(64), face: { id: 'variable', style: 'normal', weight: 400, italic: false, oblique: false, axes: [{ tag: 'wght', min: 100, default: 400, max: 900 }, { tag: 'wdth', min: 75, default: 100, max: 125 }] } },
    { path: 'assets/fonts/sample-italic.woff2', format: 'woff2', sha256: 'd'.repeat(64), face: { id: 'italic', style: 'italic', weight: 400, italic: true, oblique: false, axes: [] } }
  ]
};

test('resolves an exact static face by style and numeric weight', () => {
  const result = resolveFontFace(font, { style: 'normal', weight: 700 });
  assert.equal(result.face.id, 'bold');
  assert.equal(result.weight, 700);
  assert.deepEqual(result.warnings, []);
});

test('uses a variable weight axis when the requested weight is inside its range', () => {
  const result = resolveFontFace(font, { style: 'normal', weight: 650 });
  assert.equal(result.face.id, 'variable');
  assert.equal(result.weight, 650);
  assert.deepEqual(result.axes, { wght: 650, wdth: 100 });
});

test('reports a visible fallback when the requested style is unavailable', () => {
  const result = resolveFontFace(font, { style: 'oblique', weight: 400 });
  assert.equal(result.face.id, 'regular');
  assert.ok(result.warnings.some(value => value.code === 'STYLE_FALLBACK'));
});

test('rejects font files without explicit per-file face metadata', () => {
  const invalid = { ...font, files: [{ path: 'font.woff2', format: 'woff2', sha256: 'a'.repeat(64) }] };
  assert.throws(() => resolveFontFace(invalid), /face metadata/i);
});

test('rejects requested variable axes that are not declared by the selected face', () => {
  assert.throws(() => resolveFontFace(font, { weight: 400, axes: { opsz: 14 } }), /unsupported axis/i);
});

test('rejects variable axis values outside declared bounds', () => {
  assert.throws(() => resolveFontFace(font, { weight: 650, axes: { wdth: 140 } }), /outside.*range/i);
});

test('rejects contradictory style flags and malformed axis metadata', () => {
  const invalid = structuredClone(font);
  invalid.files[0].face.italic = true;
  assert.throws(() => resolveFontFace(invalid), /style metadata/i);
  const invalidAxis = structuredClone(font);
  invalidAxis.files[2].face.axes[0].default = 950;
  assert.throws(() => resolveFontFace(invalidAxis), /axis metadata/i);
});

test('creates a bounded local preview view model and escapes the family name for CSS', () => {
  const result = createPreviewModel({ font, text: 'Hello, 世界', sizePx: 32, weight: 400 });
  assert.equal(result.apiVersion, 1);
  assert.equal(result.specimen.text, 'Hello, 世界');
  assert.equal(result.css.fontFamily, '"Sample Sans", sans-serif');
  assert.equal(result.css.fontWeight, 400);
});


test('resolves both official Inter variable faces without renaming the family', () => {
  const inter = {
    id: 'inter',
    family: 'Inter',
    files: [
      {
        path: 'assets/fonts/inter/Inter[opsz,wght].ttf',
        format: 'ttf',
        sha256: '29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031',
        face: {
          id: 'inter-variable-normal', style: 'normal', weight: 400,
          italic: false, oblique: false,
          axes: [
            { tag: 'opsz', min: 14, default: 14, max: 32 },
            { tag: 'wght', min: 100, default: 400, max: 900 }
          ]
        }
      },
      {
        path: 'assets/fonts/inter/Inter-Italic[opsz,wght].ttf',
        format: 'ttf',
        sha256: 'acd98e64795781b2058f07b18475e0ecee2a0fe2b42a49e2f9e37d0d6bf66ce6',
        face: {
          id: 'inter-variable-italic', style: 'italic', weight: 400,
          italic: true, oblique: false,
          axes: [
            { tag: 'opsz', min: 14, default: 14, max: 32 },
            { tag: 'wght', min: 100, default: 400, max: 900 }
          ]
        }
      }
    ]
  };

  const normal = createPreviewModel({ font: inter, text: 'Brightdesk Inter preview', sizePx: 24, weight: 650, axes: { opsz: 18 } });
  const italic = resolveFontFace(inter, { style: 'italic', weight: 650, axes: { opsz: 18 } });

  assert.equal(normal.font.family, 'Inter');
  assert.equal(normal.css.fontFamily, '"Inter", sans-serif');
  assert.equal(normal.css.fontWeight, 650);
  assert.deepEqual(normal.axes, { opsz: 18, wght: 650 });
  assert.equal(normal.font.file, 'assets/fonts/inter/Inter[opsz,wght].ttf');
  assert.equal(italic.face.id, 'inter-variable-italic');
  assert.equal(italic.style, 'italic');
  assert.equal(italic.weight, 650);
  assert.deepEqual(italic.axes, { opsz: 18, wght: 650 });
});

test('rejects invalid preview sizes and oversized specimen text', () => {
  assert.throws(() => createPreviewModel({ font, text: 'x', sizePx: 0 }), /sizePx/i);
  assert.throws(() => createPreviewModel({ font, text: 'x', sizePx: 513 }), /sizePx/i);
  assert.throws(() => createPreviewModel({ font, text: 'x'.repeat(32769) }), /specimen text/i);
});

test('does not interpolate untrusted font family text into CSS', () => {
  const hostile = { ...font, family: 'Sample"; color:red;/*' };
  const result = createPreviewModel({ font: hostile, text: 'Preview' });
  assert.equal(result.css.fontFamily, '"Sample\\"; color:red;/*", sans-serif');
});

test('warns when a requested static weight is unavailable', () => {
  const staticFont = { ...font, files: font.files.filter(file => file.face.id !== 'variable') };
  const result = resolveFontFace(staticFont, { style: 'normal', weight: 600 });
  assert.equal(result.face.id, 'bold');
  assert.ok(result.warnings.some(value => value.code === 'WEIGHT_FALLBACK' && value.used === 700));
});

test('rejects a variable face whose recorded weight differs from its wght default', () => {
  const invalid = structuredClone(font);
  invalid.files[2].face.weight = 450;
  assert.throws(() => resolveFontFace(invalid), /must match the default wght axis/i);
});

test('rejects face identifiers outside the shared Brightdesk catalogue pattern', () => {
  const invalid = structuredClone(font);
  invalid.files[0].face.id = 'Regular Face';
  assert.throws(() => resolveFontFace(invalid), /face.id must use lowercase kebab-case/i);
});

test('rejects font asset paths that can escape or be reinterpreted by URL and Windows path handling', () => {
  const unsafePaths = [
    'assets/fonts/../private.woff2',
    'assets/fonts/family//regular.woff2',
    'assets/fonts/family/./regular.woff2',
    'assets/fonts/%2e%2e/private.woff2',
    'assets/fonts/family%2fprivate.woff2',
    'assets/fonts/regular.woff2?download=1',
    'assets/fonts/regular.woff2#preview',
    'assets/fonts/regular.ttf:alternate.woff2',
    'assets/fonts/regular.woff2\\u0000',
    'assets/fonts/CON/regular.woff2',
    'assets/fonts/con.txt/regular.woff2',
    'assets/fonts/COM1/regular.woff2',
    'assets/fonts/LPT¹/regular.woff2',
    'assets/fonts/folder./regular.woff2',
    'assets/fonts/folder /regular.woff2'
  ];

  for (const path of unsafePaths) {
    const invalid = structuredClone(font);
    invalid.files[0].path = path;
    assert.throws(() => resolveFontFace(invalid), /contained local font asset path/i, path);
  }

  const unicodeAndSpaces = structuredClone(font);
  unicodeAndSpaces.files[0].path = 'assets/fonts/Noto Sans/日本語-Regular.woff2';
  assert.equal(resolveFontFace(unicodeAndSpaces).file.path, 'assets/fonts/Noto Sans/日本語-Regular.woff2');
});


test('rejects remaining Windows-invalid and control characters in font asset paths', () => {
  const invalidCharacters = ['<', '>', '"', '|', '*', String.fromCharCode(1), String.fromCharCode(127)];
  for (const character of invalidCharacters) {
    const invalid = structuredClone(font);
    invalid.files[0].path = `assets/fonts/family${character}/regular.woff2`;
    assert.throws(() => resolveFontFace(invalid), /contained local font asset path/i, String(character.charCodeAt(0)));
  }
});
