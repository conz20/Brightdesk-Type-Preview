import assert from 'node:assert/strict';
import test from 'node:test';
import { createFontStyles, systemFontCollection } from '../electron/font-styles.mjs';

const axis = (tag, min, max) => ({ tag, min, default: min, max });
const file = (id, overrides = {}) => ({ format: 'ttf', face: { id, style: 'normal', weight: 400, italic: false, oblique: false, axes: [], ...overrides } });

test('makes rules for installed and online fonts, by their real name', () => {
  const css = createFontStyles({ families: [
    { id: 'lato', family: 'Lato', status: 'ready', files: [file('lato-bold', { weight: 700 })] },
    { id: 'flex', family: 'Flex', status: 'ready', files: [file('flex-var', { style: 'italic', axes: [axis('wght', 100, 900), axis('wdth', 75, 125)] })] },
    { id: 'cloud', family: 'Cloud', status: 'download-required', files: [file('cloud-regular')], fullNames: ['Cloud "Regular"'] },
    { id: 'owned', family: 'Owned', status: 'get-from-publisher', files: [] }
  ] }, 'brightdesk-font');
  assert.match(css, /font-family:"Lato";font-style:normal;font-weight:700;font-display/);
  assert.match(css, /font-family:"Flex";font-style:italic;font-weight:100 900;font-stretch:75% 125%;/);
  assert.match(css, /src:url\("brightdesk-font:\/\/files\/lato\/lato-bold"\) format\("truetype"\)/);
  assert.match(css, /font-family:"Cloud".*src:local\("Cloud \\"Regular\\""\),url\("brightdesk-font:\/\/files\/cloud\/cloud-regular"\)/);
  assert.doesNotMatch(css, /"Lato".*local\(/);
  assert.ok(!css.includes('Owned'));
});

test('a missing font that documents often name is drawn with its built-in match', () => {
  const carlito = { id: 'carlito', family: 'Carlito', status: 'ready', files: [file('carlito-regular'), file('carlito-bold-italic', { weight: 700, style: 'italic' })] };
  const missing = { id: 'calibri', family: 'Calibri', status: 'get-from-publisher', alternative: 'Carlito', files: [] };
  const css = createFontStyles({ families: [carlito, missing] }, 'brightdesk-font');
  assert.match(css, /font-family:"Calibri";font-style:normal;font-weight:400;font-display:swap;src:local\("Calibri"\),url\("brightdesk-font:\/\/files\/carlito\/carlito-regular"\)/);
  assert.match(css, /font-family:"Calibri";font-style:italic;font-weight:700;.*local\("Calibri Bold Italic"\),url\(".*carlito-bold-italic"\)/);
  assert.match(css, /font-family:"Calibri Light";.*carlito-regular/);
  assert.ok(!css.includes('"Cambria"') && !css.includes('"Aptos"'), 'only when the match is built in');

  const installed = createFontStyles({ families: [carlito, { ...missing, status: 'ready' }, { id: 'l', family: 'Calibri Light', status: 'ready', files: [] }] }, 'brightdesk-font');
  assert.ok(!installed.includes('"Calibri'), 'an installed font is left alone');
});

test('a font name cannot break out of its rule', () => {
  const css = createFontStyles({ families: [{ id: 'odd', family: 'A"; } body { color: red', status: 'ready', files: [file('odd')] }] }, 'brightdesk-font');
  assert.ok(css.startsWith('@font-face{font-family:"A\\"; } body { color: red";'));
});

test('groups the fonts on a computer and reads their styles', () => {
  const { source, platform, families } = systemFontCollection([
    { family: 'Segoe UI', fullName: 'Segoe UI Semibold Italic', style: 'Semibold Italic' },
    { family: 'Segoe UI', fullName: 'Segoe UI Semilight', style: 'Semilight' },
    { family: 'Segoe UI', fullName: 'Segoe UI', style: 'Regular' },
    { family: '.SF NS', fullName: '.SF NS', style: 'Regular' }
  ], 'win32');
  assert.deepEqual([source, platform, families.length], ['system', 'windows', 1]);
  assert.deepEqual(families[0].faces.map(face => [face.weight, face.style]), [[600, 'italic'], [350, 'normal'], [400, 'normal']]);
});

test('the size of the font window is never given to the dialogs of a product', async () => {
  const { readFile } = await import('node:fs/promises');
  const styles = await readFile(new URL('../ui/styles.mjs', import.meta.url), 'utf8');
  const rules = styles.split('\n').filter(line => /\.bd-dialog(?![\w-])/.test(line) && line.includes('{'));
  assert.equal(rules.length, 3);
  for (const rule of rules) assert.match(rule, /^\.bd-type\.bd-dialog/);
});

test('other missing Windows and Office fonts are drawn with a built-in free font, and only when it is built in', () => {
  const ready = (id, family) => ({ id, family, status: 'ready', files: [file(id + '-regular')] });
  const css = createFontStyles({ families: [ready('open-sans', 'Open Sans'), ready('selawik', 'Selawik'), ready('cascadia-mono', 'Cascadia Mono'), ready('noto-sans-jp', 'Noto Sans JP'), ready('comic-neue', 'Comic Neue')] }, 'brightdesk-font');
  for (const [name, id] of [['Verdana', 'open-sans'], ['Segoe UI', 'selawik'], ['Consolas', 'cascadia-mono'], ['Meiryo', 'noto-sans-jp'], ['MS Gothic', 'noto-sans-jp'], ['Comic Sans MS', 'comic-neue']]) {
    assert.match(css, new RegExp('font-family:"' + name + '";[^}]*src:local\\("' + name + '"\\),url\\("brightdesk-font://files/' + id + '/' + id + '-regular"\\)'), name);
  }
  assert.ok(!css.includes('"Tahoma"') && !css.includes('"Impact"'), 'no rule when the stand-in is not built in');
  const installed = createFontStyles({ families: [ready('open-sans', 'Open Sans'), { id: 'v', family: 'Verdana', status: 'ready', files: [] }] }, 'brightdesk-font');
  assert.ok(!installed.includes('"Verdana"'), 'an installed Verdana is left alone');
});
