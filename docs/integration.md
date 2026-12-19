# Using the font preview in a Brightdesk application

Brightdesk-Fonts manages fonts. This repository shows them. An application connects the two once, in its main process, and gets the full font browser and the toolbar font picker.

## Brightdesk desktop products

The ten Brightdesk products share one ready-made connection, in `electron/` and `ui/`. Copy it into a product with:

```
node scripts/sync-to-product.mjs <product folder> --fonts <Brightdesk-Fonts folder>
```

This copies the committed files of both repositories into `src/vendor`, and records the exact commits and a SHA-256 for every file in `src/vendor/fonts-vendored.json`. Add `--check` to confirm that nothing in a product has changed. Never edit the copies: change them here or in Brightdesk-Fonts, commit, and copy again.

A product then needs three things.

1. In the main process, before the app is ready: `require('./vendor/brightdesk-type-preview/electron/fonts.cjs').installFonts(require('electron'))`. This adds the private `brightdesk-font:` address, the preload script and the font styles for every window.
2. In each page's security policy: `font-src 'self' brightdesk-font:`.
3. In the main page, the script that turns the product's own menus into drop-downs:

```html
<script type="module" src="vendor/brightdesk-type-preview/ui/font-menu.mjs"
  data-font-menus="#font-family" data-size-menus="#font-size"></script>
```

Each menu stays an ordinary `<select>`. The script shows a box with a scrolling list in its place, keeps the two in step, and sends the usual `change` event, so the product's own code does not need to know about the list. Choosing an online font by name loads it from its official source for now, and the list reports the choice once it can be drawn. Clicking its cloud downloads it, so it also works offline. Typing in the size box jumps to a size in the list.

The other steps on this page are for an application that connects the parts itself.

## 1. Main process

```js
import { createFontLibrary } from 'brightdesk-fonts';
import { createPreviewHost, createWindowsDirectWriteAdapter, discoverSystemFonts, registerPreviewIpc } from 'brightdesk-type-preview';

const library = createFontLibrary({ storeDir }); // the same folder in every Brightdesk app
const adapter = createWindowsDirectWriteAdapter({ executablePath, trustedResourceRoot });
const host = createPreviewHost({
  library,
  discover: () => discoverSystemFonts(adapter),
  openExternal: url => shell.openExternal(url)
});
registerPreviewIpc({ ipcMain, host, isTrustedSender: event => event.senderFrame === window.webContents.mainFrame });
```

Use `createMacOSCoreTextAdapter` or `createLinuxFontconfigAdapter` on the other systems. If the collector cannot run, catalogue fonts still work.

## 2. Preload script

```js
contextBridge.exposeInMainWorld('brightdeskFonts', createPreviewBridge(ipcRenderer));
```

A sandboxed preload script must be bundled, because it cannot import packages.

## 3. Window

```js
import { mountFontPreview } from 'brightdesk-type-preview/ui/font-preview.mjs';
import { mountFontPicker } from 'brightdesk-type-preview/ui/font-picker.mjs';

await mountFontPreview(element, { bridge: window.brightdeskFonts });
await mountFontPicker(toolbar, { bridge: window.brightdeskFonts, value: 'Inter', onChange: family => applyFont(family) });
```

`onChange` fires only once the font is on this computer. Save `family.family`, the original name, in documents so every application finds the same font. To draw that font in a document, use `createFamilyPreview` and load the face it names in `faceToLoad` through `bridge.loadFace`.

## Online and offline

| | Online part | Offline part |
| --- | --- | --- |
| Fonts | Catalogue fonts not downloaded yet | Bundled, downloaded and installed fonts |
| What people can do | Download a font, check for new fonts, open a publisher's page | Browse the whole list, preview, compare, pick and install ready fonts |
| Where it lives | Brightdesk-Fonts `download()` and `refreshCatalogue()` | Brightdesk-Fonts `snapshot()` and `readFace()`, and everything in this repository |

The browser shows which part is in use and follows the connection while it is open. When the connection drops, only the online actions pause. A downloaded font moves to the offline part and stays there. Applications get both parts from the three steps above, with nothing extra to connect. Full details are in the [Brightdesk-Fonts online and offline guide](https://github.com/conz20/Brightdesk-Fonts/blob/main/docs/online-and-offline.md).

## Guarantees

- The window never receives a file path or a download address.
- Sample text stays in the window. It is never sent to the host or saved.
- Nothing here starts a server or uses the internet. Only Brightdesk-Fonts does, and only for a download or catalogue check the person asked for.
- Styles use `--bd-*` variables, which an application can override. No separate style sheet or relaxed security policy is needed.

## Contract

This repository accepts `brightdesk-font-library` version 1, documented in [Brightdesk-Fonts](https://github.com/conz20/Brightdesk-Fonts/blob/main/docs/font-library-interface.md). The browser tests run both repositories together, so an incompatible change fails before release.

## Languages

The browser has a language menu, and every search box also accepts the name of a language, in English or as its speakers write it. Both use the `languages` list that Brightdesk-Fonts puts in its snapshot. With an older snapshot that has no list, the menu stays hidden and search works by font name only.
