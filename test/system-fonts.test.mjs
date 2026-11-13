import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverSystemFonts, normalizeSystemFontCollection, findSystemFontFamilies } from '../src/system-fonts.mjs';

const directWriteCollection = {
  platform: 'windows',
  provider: 'windows-directwrite',
  families: [
    {
      familyName: 'Segoe UI Variable',
      faces: [
        {
          faceName: 'Segoe UI Variable Text',
          postScriptName: 'SegoeUIVariableText',
          style: 'normal',
          weight: 400,
          italic: false,
          oblique: false,
          axes: [
            { tag: 'wght', min: 300, default: 400, max: 700 },
            { tag: 'opsz', min: 8, default: 12, max: 36 }
          ],
          scripts: ['Latn'],
          languages: ['en']
        }
      ]
    }
  ]
};

test('normalizes locally installed Microsoft system fonts without claiming bundled ownership', () => {
  const result = normalizeSystemFontCollection(directWriteCollection);
  assert.equal(result.source, 'system');
  assert.equal(result.provider, 'windows-directwrite');
  assert.equal(result.families[0].familyName, 'Segoe UI Variable');
  assert.equal(result.families[0].faces[0].faceName, 'Segoe UI Variable Text');
  assert.deepEqual(result.families[0].faces[0].axes, directWriteCollection.families[0].faces[0].axes);
  assert.equal('path' in result.families[0].faces[0], false);
  assert.equal('sha256' in result.families[0].faces[0], false);
});

test('accepts each platform only with its matching native font provider', () => {
  assert.equal(normalizeSystemFontCollection({ platform: 'macos', provider: 'macos-coretext', families: [] }).provider, 'macos-coretext');
  assert.equal(normalizeSystemFontCollection({ platform: 'linux', provider: 'linux-fontconfig', families: [] }).provider, 'linux-fontconfig');
  assert.throws(() => normalizeSystemFontCollection({ ...directWriteCollection, platform: 'macos' }), /provider.*platform/i);
  assert.throws(() => normalizeSystemFontCollection({ ...directWriteCollection, provider: 'remote-font-api' }), /unsupported.*provider/i);
});

test('preserves duplicate family names as separate records rather than merging faces', () => {
  const input = {
    platform: 'linux',
    provider: 'linux-fontconfig',
    families: [
      { familyName: 'Example Sans', faces: [{ faceName: 'Example Sans Regular', style: 'normal', weight: 400, italic: false, oblique: false, axes: [] }] },
      { familyName: 'Example Sans', faces: [{ faceName: 'Example Sans Condensed', style: 'normal', weight: 400, italic: false, oblique: false, axes: [] }] }
    ]
  };
  const result = normalizeSystemFontCollection(input);
  assert.equal(result.families.length, 2);
  assert.equal(result.families[0].faces[0].faceName, 'Example Sans Regular');
  assert.equal(result.families[1].faces[0].faceName, 'Example Sans Condensed');
});

test('finds all matching family records case-insensitively without changing OS names', () => {
  const collection = normalizeSystemFontCollection({
    platform: 'macos',
    provider: 'macos-coretext',
    families: [
      { familyName: 'Aptos', faces: [{ faceName: 'Aptos', style: 'normal', weight: 400, italic: false, oblique: false, axes: [] }] },
      { familyName: 'Aptos', faces: [{ faceName: 'Aptos Display', style: 'normal', weight: 400, italic: false, oblique: false, axes: [] }] },
      { familyName: 'Arial', faces: [{ faceName: 'Arial', style: 'normal', weight: 400, italic: false, oblique: false, axes: [] }] }
    ]
  });
  const matches = findSystemFontFamilies(collection, ' aptos ');
  assert.equal(matches.length, 2);
  assert.equal(matches[0].familyName, 'Aptos');
  assert.equal(findSystemFontFamilies(collection, 'Calibri').length, 0);
});

test('rejects system font records that contain bundle paths, checksums or URLs', () => {
  const input = structuredClone(directWriteCollection);
  input.families[0].faces[0].path = 'assets/fonts/segoe.woff2';
  assert.throws(() => normalizeSystemFontCollection(input), /unsupported face field/i);
  const withChecksum = structuredClone(directWriteCollection);
  withChecksum.families[0].faces[0].sha256 = 'a'.repeat(64);
  assert.throws(() => normalizeSystemFontCollection(withChecksum), /unsupported face field/i);
});

test('rejects contradictory face style flags and invalid weight values', () => {
  const contradictory = structuredClone(directWriteCollection);
  contradictory.families[0].faces[0].italic = true;
  assert.throws(() => normalizeSystemFontCollection(contradictory), /contradictory.*style/i);
  const invalidWeight = structuredClone(directWriteCollection);
  invalidWeight.families[0].faces[0].weight = 1200;
  assert.throws(() => normalizeSystemFontCollection(invalidWeight), /weight/i);
});

test('rejects malformed or contradictory variable axis metadata', () => {
  const invalidRange = structuredClone(directWriteCollection);
  invalidRange.families[0].faces[0].axes[0].default = 800;
  assert.throws(() => normalizeSystemFontCollection(invalidRange), /axis.*range/i);
  const mismatchedWeight = structuredClone(directWriteCollection);
  mismatchedWeight.families[0].faces[0].weight = 500;
  assert.throws(() => normalizeSystemFontCollection(mismatchedWeight), /wght.*weight/i);
});

test('rejects duplicate OpenType axis tags and empty face names', () => {
  const duplicateAxis = structuredClone(directWriteCollection);
  duplicateAxis.families[0].faces[0].axes.push({ tag: 'wght', min: 100, default: 400, max: 900 });
  assert.throws(() => normalizeSystemFontCollection(duplicateAxis), /duplicate.*axis/i);
  const missingName = structuredClone(directWriteCollection);
  missingName.families[0].faces[0].faceName = '  ';
  assert.throws(() => normalizeSystemFontCollection(missingName), /faceName/i);
});

test('discovers system fonts through a supplied local native adapter', async () => {
  const result = await discoverSystemFonts({
    platform: 'windows',
    provider: 'windows-directwrite',
    async enumerate() { return { families: directWriteCollection.families }; }
  });
  assert.equal(result.source, 'system');
  assert.equal(result.families[0].familyName, 'Segoe UI Variable');
});

test('rejects a mismatched native adapter before calling it', async () => {
  let called = false;
  await assert.rejects(discoverSystemFonts({
    platform: 'windows',
    provider: 'macos-coretext',
    async enumerate() { called = true; return { families: [] }; }
  }), /provider.*platform/i);
  assert.equal(called, false);
});

test('rejects unexpected adapter output instead of accepting remote font locations', async () => {
  await assert.rejects(discoverSystemFonts({
    platform: 'linux',
    provider: 'linux-fontconfig',
    async enumerate() { return { families: [], url: 'https://fonts.example.invalid/catalogue' }; }
  }), /unsupported.*adapter result field/i);
});
