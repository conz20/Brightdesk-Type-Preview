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

const archivoFont = {
  id: 'archivo',
  family: 'Archivo',
  files: [
    {
      path: 'assets/fonts/archivo/Archivo-Variable.ttf',
      format: 'ttf',
      sha256: '0e094a7d3c7c4c25cf1310c4b30014f1dae9332220b1c2c88f4fa996f0b05053',
      face: {
        id: 'archivo-variable-normal',
        style: 'normal',
        weight: 600,
        italic: false,
        oblique: false,
        axes: [
          { tag: 'wght', min: 100, default: 600, max: 900 },
          { tag: 'wdth', min: 62, default: 100, max: 125 }
        ]
      }
    }
  ]
};

const geistMonoFont = {
  id: 'geist-mono',
  family: 'Geist Mono',
  files: [
    {
      path: 'assets/fonts/geist-mono/GeistMono-Variable.ttf',
      format: 'ttf',
      sha256: 'd00e590b8eb3a59acc329b2d044fd143ae935090b7da33199ebee27cc7de8196',
      face: {
        id: 'geist-mono-variable-normal',
        style: 'normal',
        weight: 400,
        italic: false,
        oblique: false,
        axes: [
          { tag: 'wght', min: 100, default: 400, max: 900 }
        ]
      }
    }
  ]
};

const carterOneFont = {
  id: 'carter-one',
  family: 'Carter One',
  files: [
    {
      path: 'assets/fonts/carter-one/CarterOne.ttf',
      format: 'ttf',
      sha256: '9267b32e571924b5977a3bfb068726603a1eecf2af8dadbc4262e943b53959c8',
      face: {
        id: 'carter-one-regular',
        style: 'normal',
        weight: 400,
        italic: false,
        oblique: false,
        axes: []
      }
    }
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


test('resolves the real Archivo variable-font weight and width axes from Brightdesk-Fonts metadata', () => {
  const result = resolveFontFace(archivoFont, { style: 'normal', weight: 750, axes: { wdth: 112 } });
  assert.equal(result.face.id, 'archivo-variable-normal');
  assert.deepEqual(result.axes, { wght: 750, wdth: 112 });
});

test('resolves the real Geist Mono variable-font weight axis from Brightdesk-Fonts metadata', () => {
  const result = resolveFontFace(geistMonoFont, { style: 'normal', weight: 700 });
  assert.equal(result.face.id, 'geist-mono-variable-normal');
  assert.deepEqual(result.axes, { wght: 700 });
  assert.throws(() => resolveFontFace(geistMonoFont, { axes: { wdth: 100 } }), /unsupported axis/i);
});


test('resolves Carter One as its original static Regular face', () => {
  const result = resolveFontFace(carterOneFont, { style: 'normal', weight: 400 });
  assert.equal(result.face.id, 'carter-one-regular');
  assert.equal(result.file.path, 'assets/fonts/carter-one/CarterOne.ttf');
  assert.deepEqual(result.axes, {});
  assert.deepEqual(result.warnings, []);
});
