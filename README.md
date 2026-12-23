<p align="center">
        <img src="public/favicon/icon-128.png" width="112" alt="Yumi M-x Search" />
</p>

<h1 align="center">Yumi M-x Search</h1>

<p align="center">一个 Emacs 风格的浏览器扩展，用同一个搜索框搜索网络、标签页、书签和历史记录。</p>

<p align="center">
        <img src="https://img.shields.io/badge/Browser-Chromium%20%7C%20Firefox-69b5f8?style=for-the-badge" alt="Chromium 和 Firefox" />
        <img src="https://img.shields.io/badge/Language-TypeScript-ff79a8?style=for-the-badge&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" />
        <img src="https://img.shields.io/badge/UI-React%20%2B%20Vite-ffe083?style=for-the-badge&amp;logo=react&amp;logoColor=white" alt="React 和 Vite" />
</p>

![Yumi M-x Search 在 GitHub 页面中央显示搜索面板，背景为模糊的网页](docs/images/search-panel.png)

## 下载与安装

下载并解压 [GitHub Releases](https://github.com/yumilengjiao/yumi-mx-serch/releases) 中对应浏览器的扩展包。

- [Chromium / Chrome / Edge](https://github.com/yumilengjiao/yumi-mx-serch/releases/latest/download/yumi-mx-search-chromium.zip) · 在扩展管理页开启开发者模式，加载解压后的目录。
- [Firefox](https://github.com/yumilengjiao/yumi-mx-serch/releases/latest/download/yumi-mx-search-firefox.zip) · 在 `about:debugging#/runtime/this-firefox` 点击「临时载入附加组件」，选择解压目录中的 `manifest.json`。重启后需重新加载。

## 开发与构建

使用 Node.js 26 和 pnpm 12，在项目根目录运行以下命令。

```sh
pnpm install
pnpm build:all
```

构建产物位于 `dist/chromium/` 和 `dist/firefox/`。本地开发运行 `pnpm dev`（Chromium）或 `pnpm dev:firefox`（Firefox）。

[手动验证网页没有 HTML 时仍能打开搜索](docs/test-no-dom.md)

## 许可证

本项目采用 [Apache License 2.0](LICENSE)。
