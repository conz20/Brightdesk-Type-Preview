import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** Find a checkout of Brightdesk-Fonts beside this repository. */
export function fontsRepository() {
  const places = [process.env.BRIGHTDESK_FONTS_DIR, path.join(ROOT, '..', 'Brightdesk-Fonts'), path.join(ROOT, '..', 'brightdesk-fonts')];
  const found = places.filter(Boolean).map(place => path.resolve(place)).find(place => fs.existsSync(path.join(place, 'src', 'index.mjs')));
  if (!found) throw new Error('Clone Brightdesk-Fonts beside this repository, or set BRIGHTDESK_FONTS_DIR.');
  return found;
}

export const importFonts = () => import(pathToFileURL(path.join(fontsRepository(), 'src', 'index.mjs')));
