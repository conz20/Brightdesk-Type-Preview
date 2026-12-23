/** Compare the Linux collector with real variable fonts from Brightdesk-Fonts. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseLinuxFontconfigOutput } from '../../src/native-system-fonts.mjs';
import { fontsRepository } from './fonts-repository.mjs';

const NATIVE = fileURLToPath(new URL('../../native/linux-font-discovery', import.meta.url));

test('reports the exact axes of installed variable fonts', { skip: process.platform !== 'linux' }, async t => {
  execFileSync('make', ['-C', NATIVE, 'all'], { stdio: 'ignore' });
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-fontconfig-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const config = path.join(folder, 'fonts.conf');
  await fs.writeFile(config, `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${path.join(fontsRepository(), 'assets', 'fonts')}</dir><cachedir>${folder}/cache</cachedir></fontconfig>`);
  const output = execFileSync(path.join(NATIVE, 'build', 'brightdesk-fontconfig-discovery'), { encoding: 'utf8', env: { ...process.env, FONTCONFIG_FILE: config } });
  const { families } = parseLinuxFontconfigOutput(output);
  const { fonts } = JSON.parse(await fs.readFile(path.join(fontsRepository(), 'catalogue', 'fonts.json'), 'utf8'));
  const shape = faces => faces.map(({ style, weight, axes }) => JSON.stringify([style, weight, axes])).sort();
  for (const name of ['Inter', 'Roboto', 'Open Sans', 'Playfair Display', 'Geist Mono', 'Carter One']) {
    const found = families.filter(family => family.familyName === name).flatMap(family => family.faces);
    assert.deepEqual(shape(found), shape(fonts.find(font => font.family === name).files.map(item => item.face)), name);
  }
});
