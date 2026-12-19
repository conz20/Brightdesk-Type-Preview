#!/usr/bin/env node
/**
 * Copy the font library and this preview into a Brightdesk product, so the
 * product works offline and its installer needs nothing else.
 *
 *   node scripts/sync-to-product.mjs <product folder> [--fonts <Brightdesk-Fonts folder>]
 *   node scripts/sync-to-product.mjs <product folder> --check
 *
 * Only committed files are copied. `fonts-vendored.json` records the exact
 * commits and a SHA-256 for every file; --check confirms nothing has changed.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PREVIEW = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PARTS = [
  ['brightdesk-fonts', ['src', 'bin', 'assets', 'licenses', 'package.json', 'catalogue/fonts.json', 'catalogue/font-details.json', 'catalogue/download-index.json', 'catalogue/system-only-fonts.json']],
  ['brightdesk-type-preview', ['src', 'ui', 'electron', 'package.json']]
];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

const args = process.argv.slice(2);
const fontsAt = args.indexOf('--fonts');
const fontsRoot = path.resolve(fontsAt >= 0 ? args.splice(fontsAt, 2)[1] : path.join(PREVIEW, '..', 'brightdesk-fonts'));
const check = args.includes('--check');
const [product] = args.filter(value => value !== '--check');
if (!product) {
  console.error('Usage: sync-to-product.mjs <product folder> [--fonts <folder>] [--check]');
  process.exit(1);
}
const vendor = path.resolve(product, 'src', 'vendor');
const recordPath = path.join(vendor, 'fonts-vendored.json');

if (check) {
  const { files } = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
  const changed = Object.entries(files).filter(([name, sha]) => {
    const file = path.join(vendor, name);
    return !fs.existsSync(file) || digest(fs.readFileSync(file)) !== sha;
  });
  for (const [name] of changed) console.error('Changed or missing: ' + name);
  console.log(`${Object.keys(files).length - changed.length} of ${Object.keys(files).length} font files match.`);
  process.exit(changed.length ? 1 : 0);
}

const record = { note: 'Copied by Brightdesk-Type-Preview/scripts/sync-to-product.mjs. Do not edit these files here.', sources: {}, files: {} };
for (const [name, wanted] of PARTS) {
  const root = name === 'brightdesk-fonts' ? fontsRoot : PREVIEW;
  const git = (...command) => execFileSync('git', ['-C', root, ...command], { maxBuffer: 256 * 1024 * 1024 });
  record.sources[name] = git('rev-parse', 'HEAD').toString().trim();
  fs.rmSync(path.join(vendor, name), { recursive: true, force: true });
  for (const file of git('ls-tree', '-r', '-z', '--name-only', 'HEAD', '--', ...wanted).toString().split('\0').filter(Boolean)) {
    const bytes = git('show', `HEAD:${file}`);
    const target = path.join(vendor, name, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    record.files[`${name}/${file}`] = digest(bytes);
  }
}
fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n');
console.log(`Copied ${Object.keys(record.files).length} files into ${path.basename(path.resolve(product))}.`);
