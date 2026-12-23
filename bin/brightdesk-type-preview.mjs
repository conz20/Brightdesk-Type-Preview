#!/usr/bin/env node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createLinuxFontconfigAdapter, createMacOSCoreTextAdapter, createWindowsDirectWriteAdapter, discoverSystemFonts } from '../src/index.mjs';
import { createStandalonePage } from '../src/standalone.mjs';

const HELP = `Make a Brightdesk font preview page you can open without the internet.

  brightdesk-type-preview --fonts <Brightdesk-Fonts folder> --output <file.html>

  --store <folder>   Where Brightdesk keeps downloaded fonts
  --helper <file>    The built font collector, to include fonts on this computer
`;
const ADAPTERS = { linux: createLinuxFontconfigAdapter, darwin: createMacOSCoreTextAdapter, win32: createWindowsDirectWriteAdapter };

async function main() {
  const { values } = parseArgs({ options: { fonts: { type: 'string' }, store: { type: 'string' }, helper: { type: 'string' }, output: { type: 'string' }, help: { type: 'boolean' } } });
  if (values.help || !values.fonts || !values.output) {
    console.log(HELP);
    process.exitCode = values.help ? 0 : 1;
    return;
  }
  const { createFontLibrary } = await import(pathToFileURL(path.resolve(values.fonts, 'src', 'index.mjs')));
  const storeDir = path.resolve(values.store ?? process.env.BRIGHTDESK_FONT_STORE ?? path.join(os.tmpdir(), 'brightdesk-no-downloads'));
  let systemFonts = null;
  if (values.helper) {
    const executablePath = path.resolve(values.helper);
    systemFonts = await discoverSystemFonts(ADAPTERS[process.platform]({ executablePath, trustedResourceRoot: path.dirname(executablePath) }));
  }
  const page = await createStandalonePage({ library: createFontLibrary({ storeDir }), systemFonts });
  await fs.writeFile(path.resolve(values.output), page);
  console.log(`Saved ${path.resolve(values.output)}`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
