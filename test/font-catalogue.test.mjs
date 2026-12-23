import test from 'node:test';
import assert from 'node:assert/strict';
import { createFontCatalogueCollection } from '../src/font-catalogue.mjs';

function makeFont(family = 'Inter', id = 'google-inter') {
  const path = 'assets/fonts/google/inter/Inter-Regular.ttf';
  return {
    id,
    family,
    version: 'google-fonts-06bfe0d6',
    source: {
      name: 'Google Fonts official pinned revision',
      url: 'https://github.com/google/fonts/tree/06bfe0d62a98375cb09c942fa18e68bd32cff057/ofl/inter',
      retrievedAt: '2026-11-24'
    },
    license: {
      spdxId: 'OFL-1.1',
      textFile: 'licenses/inter-OFL.txt',
      licenseUrl: 'https://openfontlicense.org/open-font-license-official-text/',
      copyright: 'Copyright 2026 The Inter Project Authors',
      author: 'Rasmus Andersson',
      redistributionAllowed: true,
      embeddingAllowed: true,
      modificationAllowed: true,
      reservedFontName: false
    },
    styles: ['normal'],
    scripts: ['Latin'],
    files: [{
      path,
      format: 'ttf',
      sha256: 'a'.repeat(64),
      face: {
        id: 'inter-regular',
        style: 'normal',
        weight: 400,
        italic: false,
        oblique: false,
        axes: []
      }
    }]
  };
}

function makeDetails(font) {
  return {
    schemaVersion: 1,
    families: [{
      id: font.id,
      family: font.family,
      files: [{
        path: font.files[0].path,
        fullName: font.family + ' Regular',
        postScriptName: font.family.replaceAll(' ', '') + '-Regular'
      }]
    }]
  };
}

function makeCatalogue(fonts = [makeFont()]) {
  return { schemaVersion: 1, fonts };
}

function windowsFonts(families = []) {
  return {
    source: 'system',
    platform: 'windows',
    provider: 'windows-directwrite',
    families
  };
}

function installedFace(familyName, faceName = familyName) {
  return {
    familyName,
    faces: [{
      faceName,
      style: 'normal',
      weight: 400,
      italic: false,
      oblique: false,
      axes: []
    }]
  };
}

test('lists an approved font before download but marks it unavailable for use', () => {
  const font = makeFont();
  const result = createFontCatalogueCollection({
    catalogue: makeCatalogue([font]),
    details: makeDetails(font)
  });

  assert.equal(result.source, 'combined');
  assert.deepEqual(result.families, [{
    familyName: 'Inter',
    availability: 'download-required',
    packageId: 'google-inter',
    version: 'google-fonts-06bfe0d6',
    faces: [{
      faceName: 'Inter Regular',
      postScriptName: 'Inter-Regular',
      style: 'normal',
      weight: 400,
      italic: false,
      oblique: false,
      axes: []
    }]
  }]);
  assert.equal(JSON.stringify(result).includes('assets/fonts'), false);
  assert.equal(JSON.stringify(result).includes('sha256'), false);
  assert.equal(JSON.stringify(result).includes('https://'), false);
});

test('marks first-install font packages ready when their verified family IDs are installed', () => {
  const font = makeFont();
  const result = createFontCatalogueCollection({
    catalogue: makeCatalogue([font]),
    details: makeDetails(font),
    installedPackageIds: ['google-inter']
  });

  assert.deepEqual(result.families, [{
    familyName: 'Inter',
    faces: [{
      faceName: 'Inter Regular',
      postScriptName: 'Inter-Regular',
      style: 'normal',
      weight: 400,
      italic: false,
      oblique: false,
      axes: []
    }]
  }]);
});

test('combines local Microsoft system-font recognition with a separate synthetic Brightdesk catalogue family', () => {
  const font = makeFont('Brightdesk Test Sans', 'test-brightdesk-sans');
  const result = createFontCatalogueCollection({
    catalogue: makeCatalogue([font]),
    details: makeDetails(font),
    systemFonts: windowsFonts([installedFace('Aptos', 'Aptos Display')])
  });

  assert.equal(result.families.length, 2);
  const installedAptos = result.families.find(item => item.familyName === 'Aptos');
  const catalogueFont = result.families.find(item => item.familyName === 'Brightdesk Test Sans');

  assert.ok(installedAptos);
  assert.equal(installedAptos.availability, undefined);
  assert.equal(installedAptos.faces[0].faceName, 'Aptos Display');
  assert.ok(catalogueFont);
  assert.equal(catalogueFont.availability, 'download-required');
  assert.equal(catalogueFont.packageId, 'test-brightdesk-sans');
});


test('labels all five locally installed Aptos families as system fonts without adding font binaries', () => {
  const aptosFamilies = [
    'Aptos',
    'Aptos Display',
    'Aptos Mono',
    'Aptos Narrow',
    'Aptos Serif'
  ];
  const result = createFontCatalogueCollection({
    catalogue: makeCatalogue([]),
    details: { schemaVersion: 1, families: [] },
    systemFonts: windowsFonts(aptosFamilies.map(family => installedFace(family)))
  });

  assert.deepEqual(
    result.families.map(family => family.familyName),
    aptosFamilies
  );
  for (const family of result.families) {
    assert.equal(family.category, 'System Fonts');
    assert.deepEqual(family.collections, ['System Fonts']);
    assert.equal(family.availability, undefined);
  }
  assert.equal(JSON.stringify(result).includes('assets/fonts'), false);
  assert.equal(JSON.stringify(result).includes('sha256'), false);
  assert.equal(JSON.stringify(result).includes('https://'), false);
});

test('does not invent Aptos families when the operating system reports none installed', () => {
  const result = createFontCatalogueCollection({
    catalogue: makeCatalogue([]),
    details: { schemaVersion: 1, families: [] },
    systemFonts: windowsFonts([])
  });

  assert.deepEqual(result.families, []);
});

test('does not mark an uninstalled catalogue font ready just because another package is installed', () => {
  const inter = makeFont();
  const cascadia = makeFont('Cascadia Code', 'microsoft-cascadia-code');
  const result = createFontCatalogueCollection({
    catalogue: makeCatalogue([inter, cascadia]),
    details: {
      schemaVersion: 1,
      families: [
        ...makeDetails(inter).families,
        ...makeDetails(cascadia).families
      ]
    },
    installedPackageIds: ['microsoft-cascadia-code']
  });

  assert.equal(result.families.find(item => item.familyName === 'Inter').availability, 'download-required');
  assert.equal(result.families.find(item => item.familyName === 'Cascadia Code').availability, undefined);
});

test('rejects missing licence permission, missing face provenance and duplicate family IDs', () => {
  const font = makeFont();
  const restricted = structuredClone(font);
  restricted.license.embeddingAllowed = false;
  assert.throws(() => createFontCatalogueCollection({
    catalogue: makeCatalogue([restricted]),
    details: makeDetails(restricted)
  }), /embedding/i);

  const missingDetails = makeDetails(font);
  missingDetails.families[0].files = [];
  assert.throws(() => createFontCatalogueCollection({
    catalogue: makeCatalogue([font]),
    details: missingDetails
  }), /full-name metadata/i);

  const duplicate = makeFont('Inter Copy', 'google-inter');
  assert.throws(() => createFontCatalogueCollection({
    catalogue: makeCatalogue([font, duplicate]),
    details: {
      schemaVersion: 1,
      families: [...makeDetails(font).families, ...makeDetails(duplicate).families]
    }
  }), /duplicate family ID/i);
});

test('rejects unsafe package IDs and missing local installation evidence', () => {
  const font = makeFont();
  font.id = '../escape';
  assert.throws(() => createFontCatalogueCollection({
    catalogue: makeCatalogue([font]),
    details: makeDetails(font)
  }), /package ID/i);

  const good = makeFont();
  const result = createFontCatalogueCollection({
    catalogue: makeCatalogue([good]),
    details: makeDetails(good),
    installedPackageIds: []
  });
  assert.equal(result.families[0].availability, 'download-required');
});


test('rejects contradictory face flags, duplicate axes and invalid weight defaults', () => {
  const styleMismatch = makeFont();
  styleMismatch.files[0].face.italic = true;
  assert.throws(() => createFontCatalogueCollection({
    catalogue: makeCatalogue([styleMismatch]),
    details: makeDetails(styleMismatch)
  }), /contradictory face style/i);

  const duplicateAxes = makeFont();
  duplicateAxes.files[0].face.axes = [
    { tag: 'wght', min: 100, default: 400, max: 900 },
    { tag: 'wght', min: 200, default: 400, max: 800 }
  ];
  assert.throws(() => createFontCatalogueCollection({
    catalogue: makeCatalogue([duplicateAxes]),
    details: makeDetails(duplicateAxes)
  }), /duplicate axis tag/i);

  const mismatchedWeight = makeFont();
  mismatchedWeight.files[0].face.axes = [{ tag: 'wght', min: 100, default: 500, max: 900 }];
  assert.throws(() => createFontCatalogueCollection({
    catalogue: makeCatalogue([mismatchedWeight]),
    details: makeDetails(mismatchedWeight)
  }), /wght default/i);
});

test('rejects parent traversal and backslash package paths', () => {
  const traversal = makeFont();
  traversal.files[0].path = 'assets/fonts/../../private.ttf';
  assert.throws(() => createFontCatalogueCollection({
    catalogue: makeCatalogue([traversal]),
    details: makeDetails(traversal)
  }), /unsafe package asset path/i);

  const backslash = makeFont();
  backslash.files[0].path = 'assets\\fonts\\Inter.ttf';
  assert.throws(() => createFontCatalogueCollection({
    catalogue: makeCatalogue([backslash]),
    details: makeDetails(backslash)
  }), /unsafe package asset path/i);
});


test('preserves canonical family category and discovery collections from face details', () => {
  const font = { ...makeFont('Editorial Serif', 'editorial-serif'), category: 'Serif', collections: ['Serif', 'Display and Decorative'] };
  const details = makeDetails(font);
  details.families[0].category = 'Serif';
  details.families[0].collections = ['Serif', 'Display and Decorative'];

  const result = createFontCatalogueCollection({
    catalogue: makeCatalogue([font]),
    details
  });

  assert.equal(result.families[0].category, 'Serif');
  assert.deepEqual(result.families[0].collections, ['Serif', 'Display and Decorative']);
});

test('labels OS-discovered local fonts in the System Fonts collection', () => {
  const font = makeFont('Local Test Sans', 'local-test-sans');
  const result = createFontCatalogueCollection({
    catalogue: makeCatalogue([font]),
    details: makeDetails(font),
    systemFonts: windowsFonts([installedFace('Aptos', 'Aptos Display')])
  });
  const aptos = result.families.find(family => family.familyName === 'Aptos');

  assert.equal(aptos.category, 'System Fonts');
  assert.deepEqual(aptos.collections, ['System Fonts']);
});

test('rejects duplicate font collection tags while accepting a single primary category tag', () => {
  const font = { ...makeFont('Collection Sans', 'collection-sans'), category: 'Sans Serif', collections: ['Sans Serif', 'Variable Fonts'] };
  const details = makeDetails(font);
  details.families[0].category = 'Sans Serif';
  details.families[0].collections = ['Sans Serif', 'Variable Fonts'];
  const result = createFontCatalogueCollection({ catalogue: makeCatalogue([font]), details });
  assert.deepEqual(result.families[0].collections, ['Sans Serif', 'Variable Fonts']);

  const duplicate = structuredClone(details);
  duplicate.families[0].collections = ['Sans Serif', 'Sans Serif'];
  assert.throws(() => createFontCatalogueCollection({ catalogue: makeCatalogue([font]), details: duplicate }), /duplicate values/i);
});

test('rejects catalogue and generated face-details category mismatches', () => {
  const font = makeFont('Editorial Serif', 'editorial-serif');
  font.category = 'Sans Serif';
  font.collections = ['Sans Serif'];
  const details = makeDetails(font);
  details.families[0].category = 'Serif';
  details.families[0].collections = ['Serif'];
  assert.throws(
    () => createFontCatalogueCollection({ catalogue: makeCatalogue([font]), details }),
    /category metadata does not match/i
  );

  details.families[0].category = 'Sans Serif';
  details.families[0].collections = ['Sans Serif', 'Display'];
  assert.throws(
    () => createFontCatalogueCollection({ catalogue: makeCatalogue([font]), details }),
    /collection metadata does not match/i
  );
});
