# Using the font preview in a Brightdesk application

Brightdesk-Fonts manages fonts. This repository shows them. An application connects the two once, in its main process, and gets the full font browser and the toolbar font picker.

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
