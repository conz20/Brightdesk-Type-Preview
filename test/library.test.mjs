import assert from 'node:assert/strict';
import test from 'node:test';
import { createPreviewBridge, createPreviewHost, registerPreviewIpc } from '../src/host.mjs';
import { canPreview, createFamilyPreview, listAxes, listStyles, readFontLibrary, sampleTextFor, searchFamilies } from '../src/library.mjs';

const face = (id, weight = 400, style = 'normal', axes = []) => ({ id, style, weight, italic: style === 'italic', oblique: style === 'oblique', axes });
const file = value => ({ path: `assets/fonts/test/${value.id}.ttf`, format: 'ttf', sha256: 'a'.repeat(64), face: value });
const family = (name, overrides = {}) => ({
  id: name.toLowerCase().replace(/\s/g, '-'), family: name, origin: 'catalogue', distribution: 'bundled', status: 'ready', downloadBytes: 0, version: '1',
  category: 'Sans Serif', collections: ['Sans Serif'], scripts: ['Latin'], license: { author: 'Test' }, source: { name: 'Test', url: 'https://example.com' },
  alternative: null, files: [file(face('regular')), file(face('bold', 700)), file(face('italic', 400, 'italic'))], installedOnSystem: false, systemFaces: [], ...overrides
});
const library = families => ({ contract: 'brightdesk-font-library', contractVersion: 1, catalogueVersion: 1, platform: null, families });
const systemFace = (faceName, weight = 400, axes = []) => ({ faceName, style: 'normal', weight, italic: false, oblique: false, axes });

test('rejects a library it does not understand', () => {
  assert.throws(() => readFontLibrary({ ...library([]), contractVersion: 2 }), /version 1/);
  assert.throws(() => readFontLibrary(library([family('A'), family('A')])), /unique ID/);
  assert.throws(() => readFontLibrary(library([family('A', { status: 'free' })])), /unknown status/);
});

test('search ignores capitals, accents and spacing and lists prefix matches first', () => {
  const families = [family('My Open Sans'), family('Open Sans'), family('Café')];
  assert.deepEqual(searchFamilies(families, { query: 'opensans' }).map(item => item.family), ['Open Sans', 'My Open Sans']);
  assert.deepEqual(searchFamilies(families, { query: 'CAFE' }).map(item => item.family), ['Café']);
});

const HINDI = { tag: 'hi', name: 'Hindi', nativeName: 'हिन्दी', writingSystems: ['Devanagari'] };
const VIETNAMESE = { tag: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', writingSystems: ['Latin', 'Vietnamese'] };
const ADLAM = { tag: 'ff', name: 'Fulah (Adlam)', nativeName: '𞤆𞤵𞤤𞤢𞤪', writingSystems: ['Adlam'] };

test('finds fonts by language, by either name, with the letters that language needs', () => {
  const languages = [HINDI, VIETNAMESE, ADLAM];
  const families = [family('Plain'), family('Mukta', { scripts: ['Devanagari', 'Latin'] }), family('Viet', { scripts: ['Latin', 'Vietnamese'] }), family('Hindi Display')];
  const names = options => searchFamilies(families, { languages, ...options }).map(item => item.family);
  assert.deepEqual(names({ language: 'hi' }), ['Mukta']);
  assert.deepEqual(names({ language: 'vi' }), ['Viet']);
  assert.deepEqual(names({ query: 'hindi' }), ['Hindi Display', 'Mukta']);
  assert.deepEqual(names({ query: 'हिन्दी' }), ['Mukta']);
  assert.deepEqual(names({ query: 'tieng viet' }), ['Viet']);
});

test('sample text follows the chosen language and covers rarer scripts', () => {
  const languages = [HINDI, ADLAM];
  const mukta = family('Mukta', { scripts: ['Devanagari', 'Latin'] });
  assert.equal(sampleTextFor(mukta, { language: 'hi', languages }), HINDI.nativeName);
  assert.match(sampleTextFor(family('Plain'), { language: 'hi', languages }), /quick brown/);
  assert.equal(sampleTextFor(family('Adlam', { scripts: ['Adlam'] }), { languages }), ADLAM.nativeName);
});

test('filters separate ready, installed and downloadable fonts', () => {
  const families = [family('Ready'), family('Cloud', { status: 'download-required' }), family('Local', { files: [], installedOnSystem: true, systemFaces: [systemFace('Local')] })];
  const names = availability => searchFamilies(families, { availability }).map(item => item.family);
  assert.deepEqual(names('ready'), ['Ready', 'Local']);
  assert.deepEqual(names('installed'), ['Local']);
  assert.deepEqual(names('download'), ['Cloud']);
});

test('a font that is not on this computer cannot be previewed', () => {
  const missing = family('Cloud', { status: 'download-required' });
  assert.equal(canPreview(missing), false);
  assert.throws(() => createFamilyPreview({ family: missing, text: 'Ag', sizePx: 20 }), /downloaded or installed/);
});

test('an installed copy is previewed as the system font until Brightdesk has its own file', () => {
  const both = { installedOnSystem: true, systemFaces: [systemFace('Both Regular')] };
  const system = createFamilyPreview({ family: family('Both', { ...both, status: 'download-required' }), text: 'Ag', sizePx: 20 });
  assert.equal(system.source, 'system');
  assert.equal(system.faceToLoad, null);
  assert.equal(system.css.fontFamily, '"Both", sans-serif');
  const own = createFamilyPreview({ family: family('Both', both), text: 'Ag', sizePx: 20 });
  assert.equal(own.source, 'brightdesk');
  assert.equal(own.faceToLoad, 'regular');
  assert.equal(JSON.stringify([system, own]).includes('assets/'), false);
});

test('lists named weights for variable fonts and applies only declared axes', () => {
  const variable = family('Flex', { files: [file(face('flex', 400, 'normal', [{ tag: 'wght', min: 300, default: 400, max: 700 }, { tag: 'wdth', min: 75, default: 100, max: 100 }]))] });
  assert.deepEqual(listStyles(variable).map(style => style.label), ['Light', 'Regular', 'Medium', 'Semi Bold', 'Bold']);
  assert.deepEqual(listAxes(variable, 'flex').map(axis => axis.tag), ['wdth']);
  const preview = createFamilyPreview({ family: variable, text: 'Ag', sizePx: 20, faceId: 'flex', weight: 700, axes: { wdth: 80, slnt: -5 } });
  assert.equal(preview.css.fontVariationSettings, '"wdth" 80, "wght" 700');
});

test('accepts the fractional default weights some variable fonts use', () => {
  const fractional = family('Odd', { files: [file(face('odd', 400, 'normal', [{ tag: 'wght', min: 100, default: 399.6, max: 900 }]))] });
  assert.equal(createFamilyPreview({ family: fractional, text: 'Ag', sizePx: 20 }).css.fontWeight, 400);
});

test('styles that share a weight stay distinguishable', () => {
  const widths = family('Wide', { files: [], systemFaces: [systemFace('Wide Regular'), systemFace('Wide Condensed')] });
  assert.deepEqual(listStyles(widths).map(style => style.label), ['Regular (Wide Regular)', 'Regular (Wide Condensed)']);
});

test('sample text uses a writing system the font supports', () => {
  assert.match(sampleTextFor(family('A', { scripts: ['Symbols', 'Thai'] })), /[\u0e00-\u0e7f]/);
  assert.match(sampleTextFor(family('A', { scripts: ['Latin', 'Thai'] })), /quick brown/);
});

const fakeLibrary = overrides => ({
  snapshot: async ({ systemFonts }) => ({ ...library([family('Aptos', { id: 'aptos', distribution: 'official-source-only', source: { name: 'Microsoft', url: 'https://www.microsoft.com/x' } }), family('Other')]), systemFonts }),
  download: async (id, { onProgress }) => { onProgress({ id, receivedBytes: 1, totalBytes: 1 }); return { id, status: 'ready' }; },
  readFace: async () => Buffer.from([1, 2, 3]),
  installToSystem: async () => ({ installed: 1, directory: '/private/folder' }),
  uninstallFromSystem: async () => ({ removed: 1 }),
  ...overrides
});

test('keeps working when the system-font collector fails', async () => {
  const warnings = [];
  const host = createPreviewHost({ library: fakeLibrary(), discover: async () => { throw new Error('no helper'); }, onWarning: error => warnings.push(error.message) });
  assert.equal((await host.getLibrary()).systemFonts, null);
  assert.deepEqual(warnings, ['no helper']);
});

test('reads installed fonts once, then again after an install, and hides local paths', async () => {
  let reads = 0;
  const host = createPreviewHost({ library: fakeLibrary(), discover: async () => { reads += 1; return { reads }; } });
  await host.getLibrary();
  await host.getLibrary();
  assert.equal(reads, 1);
  assert.deepEqual(await host.install('other'), { installed: 1 });
  await host.getLibrary();
  assert.equal(reads, 2);
});

test('only opens publisher pages for publisher-only fonts', async () => {
  const opened = [];
  const host = createPreviewHost({ library: fakeLibrary(), openExternal: url => opened.push(url) });
  await host.openPublisherPage('aptos');
  assert.deepEqual(opened, ['https://www.microsoft.com/x']);
  await assert.rejects(host.openPublisherPage('other'), /no publisher page/);
  await assert.rejects(host.openPublisherPage('missing'), /no publisher page/);
});

test('the Electron bridge carries data, progress and error codes, and refuses strangers', async () => {
  const handlers = new Map();
  const listeners = new Map();
  let trusted = true;
  const failing = Object.assign(new Error('offline'), { code: 'FONT_OFFLINE' });
  const host = createPreviewHost({ library: fakeLibrary({ refreshCatalogue: async () => { throw failing; } }) });
  const disconnect = registerPreviewIpc({
    host, isTrustedSender: () => trusted,
    ipcMain: { handle: (name, handler) => handlers.set(name, handler), removeHandler: name => handlers.delete(name) }
  });
  const sender = { send: (name, value) => listeners.get(name)?.({}, value) };
  const bridge = createPreviewBridge({
    invoke: async (name, ...args) => structuredClone(await handlers.get(name)({ sender }, ...args)),
    on: (name, listener) => listeners.set(name, listener),
    removeListener: name => listeners.delete(name)
  });
  const progress = [];
  await bridge.download('other', value => progress.push(value.receivedBytes));
  assert.deepEqual(progress, [1]);
  assert.equal(listeners.size, 0);
  assert.deepEqual([...await bridge.loadFace('other', 'regular')], [1, 2, 3]);
  await assert.rejects(bridge.refreshCatalogue(), { code: 'FONT_OFFLINE' });
  trusted = false;
  await assert.rejects(bridge.getLibrary(), /refused/);
  disconnect();
  assert.equal(handlers.size, 0);
});
