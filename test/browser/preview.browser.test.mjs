/** End-to-end checks: real Brightdesk-Fonts, real font files, real Chrome. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createPreviewHost } from '../../src/host.mjs';
import { canPreview, createFamilyPreview, listStyles, readFontLibrary } from '../../src/library.mjs';
import { openPage } from './chrome.mjs';
import { fontsRepository, importFonts } from './fonts-repository.mjs';

const { createFontLibrary } = await importFonts();
const storeDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-store-'));
test.after(() => fs.rm(storeDir, { recursive: true, force: true }));

const systemFamily = { win32: 'Arial', darwin: 'Helvetica', linux: 'DejaVu Sans' }[process.platform];
const providers = { win32: ['windows', 'windows-directwrite'], darwin: ['macos', 'macos-coretext'], linux: ['linux', 'linux-fontconfig'] }[process.platform];
const discover = async () => ({
  source: 'system', platform: providers[0], provider: providers[1],
  families: [{ familyName: systemFamily, faces: [{ faceName: systemFamily, style: 'normal', weight: 400, italic: false, oblique: false, axes: [] }] }]
});
const installer = { install: async faces => ({ installed: faces.length }), uninstall: async faces => ({ removed: faces.length }) };
const makeHost = overrides => createPreviewHost({ library: createFontLibrary({ storeDir, installer, ...overrides }), discover });
const offline = async () => { throw new TypeError('offline'); };

// Helpers that run inside the page.
const ready = () => document.querySelector('.bd-stage')?.childElementCount > 0 && document.querySelector('.bd-list-row') !== null;
const title = name => document.querySelector('.bd-title')?.textContent === name;
const type = (selector, value) => {
  const input = document.querySelector(selector);
  input.value = value;
  input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  return true;
};
const click = selector => { const node = document.querySelector(selector); node?.click(); return Boolean(node); };
const clickText = text => { const node = [...document.querySelectorAll('button')].find(item => item.textContent.startsWith(text)); node?.click(); return Boolean(node); };
const specimen = () => {
  const node = document.querySelector('.bd-stage[aria-busy=false] .bd-specimen');
  if (!node) return null;
  const range = document.createRange();
  range.selectNodeContents(node);
  return { face: node.dataset.face, width: range.getBoundingClientRect().width, family: node.style.fontFamily };
};

async function choose(tab, name, id) {
  await tab.evaluate(type, 'input[type=search]', name);
  await tab.waitFor(click, `[data-id="${id}"]`);
  await tab.waitFor(title, name);
}

test('every ready family in the real library resolves to a preview', async () => {
  const library = readFontLibrary(await makeHost({ fetchImpl: offline }).getLibrary());
  assert.ok(library.families.length > 2000);
  for (const family of library.families.filter(canPreview)) {
    for (const style of listStyles(family)) {
      assert.equal(createFamilyPreview({ family, text: 'Ag', sizePx: 20, faceId: style.faceId, weight: style.weight }).css.fontWeight, style.weight);
    }
  }
});

test('every downloadable family will resolve to a preview once downloaded', async () => {
  const library = await makeHost({ fetchImpl: offline }).getLibrary();
  const downloadable = library.families.filter(family => family.status === 'download-required');
  assert.ok(downloadable.length > 1900);
  for (const family of downloadable) {
    const styles = listStyles({ ...family, status: 'ready' });
    assert.equal(new Set(styles.map(style => style.label)).size, styles.length, family.family);
    for (const style of styles) createFamilyPreview({ family: { ...family, status: 'ready' }, text: 'Ag', sizePx: 20, faceId: style.faceId, weight: style.weight });
  }
});

test('browse, preview, download, compare and work offline in a real browser', { timeout: 240_000 }, async t => {
  const tab = await openPage({ host: makeHost() });
  t.after(() => tab.close());
  await tab.waitFor(ready);

  await t.test('lists thousands of fonts but draws only the visible rows', async () => {
    assert.match(await tab.evaluate(() => document.querySelector('.bd-count').textContent), /^2,0\d\d fonts$/);
    assert.ok(await tab.evaluate(() => document.querySelectorAll('.bd-list-row').length) < 40);
  });

  await t.test('a bundled variable font is drawn from its own file and its controls change it', async () => {
    await choose(tab, 'Roboto', 'roboto');
    const before = await tab.waitFor(specimen);
    assert.match(before.family, /Brightdesk roboto/);
    assert.ok(await tab.evaluate(face => [...document.fonts].some(font => font.family.includes(face) && font.status === 'loaded'), before.face));
    const fallback = await tab.evaluate(() => {
      const node = document.querySelector('.bd-stage .bd-specimen').cloneNode(true);
      node.style.fontFamily = 'monospace';
      node.style.position = 'absolute';
      document.body.append(node);
      const { width } = node.getBoundingClientRect();
      node.remove();
      return width;
    });
    assert.notEqual(Math.round(before.width), Math.round(fallback));
    await tab.screenshot('1-sample');

    await tab.evaluate(type, '[data-axis=wdth]', '75');
    const narrow = await tab.waitFor(width => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('.bd-stage .bd-specimen'));
      const now = range.getBoundingClientRect().width;
      return now < width - 5 && now;
    }, before.width);
    assert.ok(narrow < before.width);

    const italic = await tab.evaluate(() => [...document.querySelector('.bd-controls select').options].find(option => option.text === 'Bold Italic').value);
    await tab.evaluate(type, '.bd-controls select', italic);
    await tab.waitFor(() => {
      const { style } = document.querySelector('.bd-stage .bd-specimen');
      return style.fontStyle === 'italic' && style.fontWeight === '700';
    });
  });

  await t.test('typed text is shown as text and never run as code', async () => {
    await tab.evaluate(type, 'textarea', '<img src=x onerror="window.hacked=1">');
    await tab.waitFor(() => document.querySelector('.bd-stage').textContent.includes('<img'));
    assert.equal(await tab.evaluate(() => document.querySelector('.bd-stage img') === null && window.hacked === undefined), true);
    await tab.evaluate(type, 'textarea', '');
  });

  await t.test('explains a font that needs downloading, then downloads and draws it', async () => {
    await choose(tab, 'Lato', 'ofl-lato');
    await tab.waitFor(() => document.querySelector('.bd-empty')?.textContent.includes('Download this font'));
    await tab.screenshot('2-download');
    assert.ok(await tab.evaluate(clickText, 'Download'));
    await tab.waitFor(() => document.querySelector('.bd-notice').textContent.includes('is installed'));
    assert.match((await tab.waitFor(specimen)).family, /Brightdesk ofl-lato/);
  });

  await t.test('shows every style, a document and a comparison', async () => {
    await tab.evaluate(click, '[data-view=styles]');
    await tab.waitFor(() => document.querySelectorAll('.bd-style-row').length >= 10);
    await tab.screenshot('3-styles');
    await tab.evaluate(click, '[data-view=document]');
    await tab.waitFor(() => document.querySelectorAll('.bd-page td').length === 6);
    await tab.screenshot('4-document');
    assert.ok(await tab.evaluate(clickText, 'Add to compare'));
    await choose(tab, 'Playfair Display', 'playfairdisplay');
    assert.ok(await tab.evaluate(clickText, 'Add to compare'));
    await tab.evaluate(click, '[data-view=compare]');
    await tab.waitFor(() => document.querySelectorAll('.bd-compare-row .bd-specimen').length === 2);
    await tab.screenshot('5-compare');
    await tab.evaluate(click, '[data-view=sample]');
  });

  await t.test('finds and draws a font for a language', async () => {
    await tab.evaluate(type, 'input[type=search]', '');
    await tab.evaluate(type, '[aria-label=Language]', 'km');
    await tab.waitFor(() => /^\d\d fonts$/.test(document.querySelector('.bd-count').textContent));
    await choose(tab, 'Khmer Busra', 'sil-library-khmer-busra');
    assert.ok(await tab.evaluate(clickText, 'Download'));
    await tab.waitFor(() => document.querySelector('.bd-notice').textContent.includes('is installed'));
    assert.match((await tab.waitFor(specimen)).family, /Brightdesk khmer-busra/);
    assert.equal(await tab.evaluate(() => document.querySelector('.bd-stage .bd-specimen').textContent), 'ខ្មែរ');
    await tab.screenshot('7-language');
    await tab.evaluate(type, '[aria-label=Language]', 'all');
  });

  await t.test('says when nothing matches', async () => {
    await tab.evaluate(type, 'input[type=search]', 'Zzqxw');
    await tab.waitFor(() => document.querySelector('.bd-count').textContent === 'No fonts or languages match that name.');
    await tab.evaluate(type, 'input[type=search]', '');
    await tab.waitFor(() => /fonts$/.test(document.querySelector('.bd-count').textContent));
  });

  await t.test('previews a font installed on this computer', async () => {
    await tab.evaluate(type, 'input[type=search]', '');
    await tab.evaluate(type, '[aria-label=Availability]', 'installed');
    await tab.waitFor(() => document.querySelector('.bd-count').textContent === '1 font');
    await tab.evaluate(click, '.bd-list-row');
    await tab.waitFor(title, systemFamily);
    assert.ok((await tab.waitFor(specimen)).family.includes(systemFamily));
    await tab.evaluate(type, '[aria-label=Availability]', 'all');
  });

  await t.test('Aptos is linked to its publisher, never downloaded', async () => {
    await choose(tab, 'Aptos', 'microsoft-aptos');
    await tab.waitFor(() => document.querySelector('.bd-empty')?.textContent.includes('Brightdesk cannot supply it'));
    assert.equal(await tab.evaluate(() => [...document.querySelectorAll('.bd-actions button')].some(button => button.textContent.startsWith('Download'))), false);
  });

  await t.test('works from the keyboard and labels every control', async () => {
    await tab.evaluate(type, 'input[type=search]', 'Open Sans');
    await tab.evaluate(() => { document.querySelector('input[type=search]').focus(); });
    await tab.press('ArrowDown');
    await tab.waitFor(title, 'Open Sans');
    assert.equal(await tab.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-activedescendant'))?.getAttribute('aria-selected')), 'true');
    await tab.evaluate(() => { document.querySelector('[role=tab][aria-selected=true]').focus(); });
    await tab.press('ArrowRight');
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.view), 'styles');
    const { nodes } = await tab.send('Accessibility.getFullAXTree');
    const interactive = new Set(['button', 'textbox', 'searchbox', 'combobox', 'slider', 'listbox', 'tab', 'option']);
    const unnamed = nodes.filter(node => !node.ignored && interactive.has(node.role?.value) && !node.name?.value);
    assert.deepEqual(unnamed.map(node => node.role.value), []);
  });

  await t.test('fits a narrow window and follows dark mode', async () => {
    await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await tab.send('Emulation.setDeviceMetricsOverride', { width: 420, height: 860, deviceScaleFactor: 1, mobile: false });
    await tab.waitFor(() => innerWidth === 420);
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth), 420);
    await tab.screenshot('6-narrow-dark');
  });

  assert.deepEqual(tab.errors, []);
  assert.ok(tab.requests.every(url => url.startsWith('https://brightdesk.test/')), 'the preview makes no other requests');
});

test('downloaded fonts still preview offline, and a failed download is explained', { timeout: 120_000 }, async t => {
  const tab = await openPage({ host: makeHost({ fetchImpl: offline }) });
  t.after(() => tab.close());
  await tab.waitFor(ready);
  await choose(tab, 'Lato', 'ofl-lato');
  assert.match((await tab.waitFor(specimen)).family, /Brightdesk ofl-lato/);
  await choose(tab, 'Abel', 'ofl-abel');
  assert.ok(await tab.evaluate(clickText, 'Download'));
  await tab.waitFor(() => document.querySelector('.bd-notice').textContent.includes('could not be reached'));
  assert.deepEqual(tab.errors, []);
});

test('shows the online and offline parts and follows the connection', { timeout: 120_000 }, async t => {
  const tab = await openPage({ host: makeHost() });
  t.after(() => tab.close());
  await tab.waitFor(ready);
  const groups = await tab.evaluate(() => [...document.querySelectorAll('[aria-label=Availability] optgroup')].map(group => group.label));
  assert.deepEqual(groups, ['Offline', 'Online']);
  const status = text => document.querySelector('.bd-connection').textContent.startsWith(text);
  await tab.waitFor(status, 'Online.');
  await choose(tab, 'Abel', 'ofl-abel');

  const connect = offline => tab.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const downloadDisabled = () => [...document.querySelectorAll('.bd-actions button')].find(button => button.textContent.startsWith('Download')).disabled;
  await connect(true);
  await tab.waitFor(status, 'Offline.');
  await tab.waitFor(() => document.querySelector('.bd-empty')?.textContent.includes('Connect to the internet'));
  assert.equal(await tab.evaluate(downloadDisabled), true);
  await tab.screenshot('8-offline');
  await choose(tab, 'Inter', 'inter');
  assert.match((await tab.waitFor(specimen)).family, /Brightdesk inter/);

  await choose(tab, 'Abel', 'ofl-abel');
  await connect(false);
  await tab.waitFor(status, 'Online.');
  assert.equal(await tab.evaluate(downloadDisabled), false);
  assert.deepEqual(tab.errors, []);
});

test('the font picker filters, downloads on choice and reports the family', { timeout: 120_000 }, async t => {
  const tab = await openPage({ host: makeHost() });
  t.after(() => tab.close());
  await tab.waitFor(ready);
  await tab.evaluate(async () => {
    const { mountFontPicker } = await import('/ui/font-picker.mjs');
    document.body.innerHTML = '<div id="picker"></div>';
    window.chosen = [];
    window.picker = await mountFontPicker(document.getElementById('picker'), { bridge: window.brightdeskFonts, value: 'Inter', onChange: family => window.chosen.push(family.family) });
    document.querySelector('[role=combobox]').focus();
  });
  await tab.evaluate(click, '.bd-picker-arrow');
  await tab.waitFor(() => document.querySelector('.bd-picker-popup:popover-open .bd-list-row') !== null);
  assert.ok(await tab.evaluate(() => { const list = document.querySelector('.bd-picker-popup .bd-list'); list.scrollTop = 20_000; return list.scrollTop === 20_000; }), 'the whole font list can be scrolled');
  await tab.evaluate(click, '.bd-picker-arrow');
  await tab.waitFor(() => document.querySelector('.bd-picker-popup:popover-open') === null);
  const marks = () => [...document.querySelectorAll('.bd-picker-popup .bd-list-row')].map(row => [row.getAttribute('aria-label'), row.querySelector('.bd-cloud') !== null]);
  await tab.evaluate(type, '[role=combobox]', 'Lobster');
  await tab.waitFor(() => document.querySelectorAll('.bd-picker-popup .bd-list-row').length === 2);
  assert.deepEqual(await tab.evaluate(marks), [['Lobster', false], ['Lobster Two, Online', true]], 'only the online font has the cloud');
  await tab.screenshot('7-cloud');

  // A name that matches nothing says so straight under the box, not below an empty list.
  await tab.evaluate(type, '[role=combobox]', 'Zzqxw');
  await tab.waitFor(() => document.querySelector('.bd-picker-message').textContent.includes('No fonts'));
  const gap = await tab.evaluate(() => document.querySelector('.bd-picker-message').getBoundingClientRect().top - document.querySelector('.bd-picker-popup').getBoundingClientRect().top);
  assert.ok(gap < 40, `the message sits at the top of the list (${gap}px down)`);
  await tab.evaluate(type, '[role=combobox]', 'Lobster');
  await tab.waitFor(() => document.querySelectorAll('.bd-picker-popup .bd-list-row').length === 2);

  // The cloud downloads the font, stays in the list and changes nothing else.
  await tab.evaluate(click, '.bd-picker-popup .bd-cloud-box');
  await tab.waitFor(() => document.querySelector('.bd-picker-message').textContent.includes('is installed'));
  assert.deepEqual(await tab.evaluate(marks), [['Lobster', false], ['Lobster Two', false]], 'the cloud goes once the font is downloaded');
  assert.deepEqual(await tab.evaluate(() => window.chosen), []);
  await tab.screenshot('7-installed');

  // Without online use, choosing a name downloads the font first.
  await tab.evaluate(type, '[role=combobox]', 'Aclonica');
  await tab.waitFor(() => document.querySelectorAll('.bd-picker-popup .bd-list-row').length === 1);
  await tab.press('ArrowDown');
  await tab.press('Enter');
  await tab.waitFor(() => window.chosen[0] === 'Aclonica');
  assert.equal(await tab.evaluate(() => `${window.picker.value} ${document.querySelector('[role=combobox]').value}`), 'Aclonica Aclonica');

  // With it, choosing a name uses the font and leaves the cloud.
  await tab.evaluate(() => { window.used = []; window.brightdeskFonts.useOnline = async family => { window.used.push(family.family); }; });
  await tab.evaluate(type, '[role=combobox]', 'Acme');
  await tab.waitFor(() => document.querySelector('.bd-picker-popup .bd-list-row')?.getAttribute('aria-label') === 'Acme, Online');
  await tab.press('ArrowDown');
  await tab.press('Enter');
  await tab.waitFor(() => window.chosen[1] === 'Acme');
  assert.deepEqual(await tab.evaluate(() => window.used), ['Acme']);
  await tab.evaluate(type, '[role=combobox]', 'Acme');
  await tab.waitFor(() => document.querySelector('.bd-picker-popup:popover-open .bd-list-row') !== null);
  assert.deepEqual(await tab.evaluate(marks), [['Acme, Online', true]], 'a font used online is not installed');

  // Offline, an online font says why it cannot be used and changes nothing.
  await tab.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await tab.waitFor(() => !navigator.onLine);
  await tab.evaluate(click, '.bd-picker-popup .bd-list-row');
  assert.match(await tab.evaluate(() => document.querySelector('.bd-picker-message').textContent), /You are offline/);
  assert.equal(await tab.evaluate(() => window.chosen.length), 2);
  await tab.evaluate(type, '[role=combobox]', 'zzzz');
  await tab.press('Escape');
  assert.equal(await tab.evaluate(() => document.querySelector('[role=combobox]').value), 'Acme');
  assert.deepEqual(tab.errors, []);
});

test('the size box drops down, scrolls and can be typed in', { timeout: 120_000 }, async t => {
  const tab = await openPage({ host: makeHost() });
  t.after(() => tab.close());
  await tab.waitFor(ready);
  await tab.evaluate(async () => {
    const { mountSizePicker } = await import('/ui/size-picker.mjs');
    document.body.innerHTML = '<div id="sizes"></div>';
    window.sizes = [];
    const choices = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72].map(size => ({ value: `${size}pt`, text: String(size) }));
    window.picker = mountSizePicker(document.getElementById('sizes'), { choices, value: '11pt', onChange: size => window.sizes.push(size) });
  });
  assert.ok(await tab.evaluate(click, '.bd-picker-arrow'));
  assert.equal(await tab.evaluate(() => document.querySelector('.bd-size-row[aria-selected=true]').textContent), '11');
  assert.ok(await tab.evaluate(() => { const list = document.querySelector('.bd-size-list'); list.scrollTop = 9999; return list.scrollTop > 0; }), 'the size list scrolls');
  await tab.evaluate(() => [...document.querySelectorAll('.bd-size-row')].at(-1).click());
  assert.equal(await tab.evaluate(() => document.querySelector('[role=combobox]').value), '72');
  await tab.evaluate(() => document.querySelector('[role=combobox]').focus());
  await tab.evaluate(type, '[role=combobox]', '18');
  await tab.press('Enter');
  assert.deepEqual(await tab.evaluate(() => window.sizes), ['72pt', '18pt']);
  await tab.evaluate(type, '[role=combobox]', '500');
  await tab.press('Enter');
  await tab.waitFor(() => document.querySelector('.bd-size-popup .bd-picker-message')?.textContent === 'Choose a size from the list.');
  assert.deepEqual(await tab.evaluate(() => window.sizes), ['72pt', '18pt'], 'a size that is not listed is not used');
  await tab.evaluate(type, '[role=combobox]', '2');
  assert.equal(await tab.evaluate(() => document.querySelector('.bd-size-popup .bd-picker-message').textContent), '', 'typing again clears the message');
  assert.deepEqual(tab.errors, []);
});

test('the standalone page opens from a file with no server', { timeout: 120_000 }, async t => {
  const output = path.join(storeDir, 'preview.html');
  execFileSync(process.execPath, [
    fileURLToPath(new URL('../../bin/brightdesk-type-preview.mjs', import.meta.url)), '--fonts', fontsRepository(), '--output', output
  ], { env: { ...process.env, BRIGHTDESK_FONT_STORE: path.join(storeDir, 'empty') } });
  const tab = await openPage({ host: {}, page: pathToFileURL(output).href });
  t.after(() => tab.close());
  await tab.waitFor(ready);
  await choose(tab, 'Geist Mono', 'geist-mono');
  assert.match((await tab.waitFor(specimen)).family, /Brightdesk geist-mono/);
  assert.equal(await tab.evaluate(() => [...document.querySelectorAll('button')].some(button => button.textContent.startsWith('Install'))), false);
  assert.deepEqual(tab.errors, []);
  assert.deepEqual(tab.requests, []);
});
