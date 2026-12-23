# Brightdesk Type Preview

> **Portfolio contract:** This repository follows the [Brightdesk Portfolio Charter](https://github.com/conz20/Brightdesk-suite/blob/main/docs/architecture/BRIGHTDESK_PORTFOLIO_CHARTER.md) and the [repository hand-off map](https://github.com/conz20/Brightdesk-suite/blob/main/docs/architecture/REPOSITORY_HANDOFF_MAP.md).

The font browser, font picker and typography preview shared by Brightdesk Pages, Sheets, Decks, Notes, Database, Forms, Lists, Planner, To Do and Workspace. Fonts come from [Brightdesk-Fonts](https://github.com/conz20/Brightdesk-Fonts).

## What it does

- Browse and search more than 2,000 font families, with filters for fonts that work offline, are on this computer or are available to download.
- Preview a font with your own text, size, weight, style and variable-font settings.
- See every style, a document-style page, or up to four fonts side by side.
- Download a font to preview it inside Brightdesk before installing it on the computer.
- Choose fonts and sizes from scrolling lists in application toolbars. A cloud with a down arrow marks a font that is not downloaded.
- Use an online font straight away while connected, or choose its cloud to download it.
- Work offline with every bundled, downloaded and installed font.
- See which fonts are online and which work offline, with the list following your connection. See [online and offline](docs/integration.md#online-and-offline).

## Try it

Clone Brightdesk-Fonts beside this repository, then make a page you can open by double-clicking:

```sh
node bin/brightdesk-type-preview.mjs --fonts ../Brightdesk-Fonts --output fonts.html
```

That page previews the fonts that were ready when it was made. Downloading and installing need a Brightdesk application as the host.

## Add it to an application

See [Using the font preview in a Brightdesk application](docs/integration.md).

## Parts

| Part | Purpose |
| --- | --- |
| `ui/font-preview.mjs` | Full font browser |
| `ui/font-picker.mjs` | Toolbar font and size lists |
| `electron/` | Ready-made connection used by all ten applications |
| `src/library.mjs` | Reads the Brightdesk-Fonts library, searches it and resolves previews |
| `src/host.mjs` | Connects Brightdesk-Fonts and installed fonts to an application window |
| `src/preview-model.mjs` | Exact font-face and variable-axis resolution |
| `src/native-system-fonts.mjs`, `native/` | Installed-font collectors: DirectWrite, Core Text and Fontconfig |
| `src/font-catalogue.mjs` | Earlier catalogue adapter, kept for existing users |

## Checks

Use **Node.js 26.14.0**.

```sh
npm ci
npm run verify          # syntax and contract tests
npm run test:browser    # real Chrome with the real Brightdesk-Fonts repository; needs internet
npm run native:build:linux && npm run native:test:linux
npm run native:build:macos && npm run native:test:macos
npm run native:test:windows
```

GitHub runs all of these on Windows, macOS and Linux. The [Actions page](https://github.com/conz20/Brightdesk-Type-Preview/actions) shows the result for each commit.

## In the applications

All ten applications use these lists on `main`. They read installed fonts through Electron's local-font support, so the collectors in `native/` do not have to be packaged with them. See the [integration status](https://github.com/conz20/Brightdesk-Fonts/blob/main/docs/shared-font-integration-status.md).

## Not yet verified

- Installed copies of the applications on Windows and macOS.
- Assistive technology has been checked automatically for names, roles and keyboard use, but not yet by a person using a screen reader.

## Boundaries

- No accounts, subscriptions, telemetry, hosted preview or local server.
- Sample text and documents never leave the window.
- This repository contains no font files. Brightdesk-Fonts owns the catalogue, downloads and licences.
- Aptos and other proprietary Microsoft fonts are shown only when installed on the computer. When a document asks for Calibri, Cambria, Arial, Times New Roman, Courier New, Georgia or Aptos and the computer does not have it, a built-in free font is drawn instead and the document keeps the name. Aptos has no free font of the same width, so its lines may break in other places. The same is done for Verdana, Tahoma, Segoe UI, Trebuchet MS, Century Gothic, Franklin Gothic, Arial Narrow, Impact, Comic Sans MS, Garamond, Book Antiqua, Palatino Linotype, Consolas and Lucida Console, for the Japanese, Chinese and Korean Windows fonts (MS Gothic, Yu Gothic, Meiryo, Microsoft YaHei, SimHei, DengXian, Microsoft JhengHei, Malgun Gothic, Gulim and Dotum, drawn with Noto) and for Segoe UI Emoji and Segoe UI Symbol. Segoe UI is drawn with Microsoft's own open-licence Selawik, which is built in. These are look-alikes rather than exact-width matches, so lines may break in other places.

## Project #4 activity notifications

This repository's GitHub Actions workflow can send a minimal activity notification to the Brightdesk Project #4 monitor in `Brightdesk-Assets`. It covers approved repository activity events, including issues, pull requests, reviews, checks, releases and completed workflows. The sender runs on GitHub-hosted runners with read-only `GITHUB_TOKEN` permissions and uses the separate `BRIGHTDESK_PROJECT4_DISPATCH_TOKEN` secret only to notify `Brightdesk-Assets`. Payloads contain the approved repository name and activity category, not issue or pull-request text, commit messages, file paths, check output, artifacts or customer content.

This is maintainer-only automation, not a customer-facing feature or runtime dependency. Delivery remains inactive until the owner configures the dispatch secret and verifies an end-to-end event.
