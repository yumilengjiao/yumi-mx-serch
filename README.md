<p align="center">
        <img src="public/favicon/icon-128.png" width="112" alt="Yumi M-x Search" />
</p>

<h1 align="center">Yumi M-x Search</h1>

<p align="center">An Emacs-style search palette for Chromium and Firefox. Search the web and find open tabs, bookmarks, and browsing history from one keyboard-driven interface.</p>

<p align="center">
        <img src="https://img.shields.io/badge/Browser-Chromium%20%7C%20Firefox-69b5f8?style=for-the-badge" alt="Chromium and Firefox" />
        <img src="https://img.shields.io/badge/Language-TypeScript-ff79a8?style=for-the-badge&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" />
        <img src="https://img.shields.io/badge/UI-React%20%2B%20Vite-ffe083?style=for-the-badge&amp;logo=react&amp;logoColor=white" alt="React and Vite" />
</p>

![The Yumi M-x Search palette centered over a blurred GitHub page](docs/images/search-panel.png)

## What you can do

- Press `Alt+X` to open or close the palette, navigate with Emacs-style shortcuts, and press `Enter` to act on the selected result. You can customize the shortcuts in the extension settings.
- Type `@` to choose a search engine, or enter a keyword such as `g` followed by a space and your query. Use the search engine manager in Settings to add engines, edit their keywords and URLs, or change the default engine.
- Start a query with `%` for open tabs, `*` for bookmarks, or `#` for browsing history. Bookmark and history access require optional permissions. Type `>` to list commands from enabled plugins.
- Search and direct navigation open a new tab by default. If the exact URL is already open, the palette switches to that tab; `Alt+Enter` forces a new tab.
- Customize the palette with built-in themes or a solid color. On ordinary pages, it appears over a blurred backdrop. When the palette cannot attach to the page, it uses the toolbar popup or a standalone search window on older Firefox versions.

## Install

Download and extract the build for your browser from [GitHub Releases](https://github.com/yumilengjiao/yumi-mx-serch/releases).

- [Chromium / Chrome / Edge](https://github.com/yumilengjiao/yumi-mx-serch/releases/latest/download/yumi-mx-search-chromium.zip): Open the browser's extensions page, enable **Developer mode**, choose **Load unpacked**, and select the extracted directory containing `manifest.json`.
- [Firefox / Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/yumi-m-x-search/): Install directly from the Firefox Add-ons store.
- [Firefox (manual installation)](https://github.com/yumilengjiao/yumi-mx-serch/releases/latest/download/yumi-mx-search-firefox.zip): Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `manifest.json` from the extracted directory. A temporary add-on must be loaded again after Firefox restarts.

## Develop and build

Use Node.js 26 and pnpm 12. From the repository root, run:

```sh
pnpm install
pnpm build:all
```

For local testing, load `dist/chromium/` in Chromium or `dist/firefox/manifest.json` in Firefox. After rebuilding, click **Reload** on the installed extension; there is no need to select the directory again. Use `pnpm build` for Chromium only or `pnpm build:firefox` for Firefox only. For development mode, use `pnpm dev` or `pnpm dev:firefox`.

- [Architecture](docs/architecture.md)
- [Plugin Development API](docs/plugins.md)
- [Manual test: open search without an HTML root](docs/test-no-dom.md)
- [Coding style](docs/coding-style.md)
- [npm publishing](docs/npm-publishing.md)

## License

Licensed under the [Apache License 2.0](LICENSE).
