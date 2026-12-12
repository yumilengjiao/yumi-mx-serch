# Yumi M-x Search

使用 Emacs 风格操作搜索网络、标签页、书签与历史记录的浏览器扩展。

技术栈：pnpm + React + TypeScript + Vite，使用 CRXJS 构建 Manifest V3 扩展。首版支持 Chromium 系浏览器。

```sh
pnpm install
pnpm dev
```

在 `chrome://extensions` 开启开发者模式，加载项目的 `dist/` 目录。开发时保持 Vite 运行；正式使用执行 `pnpm build` 后重新加载扩展，不需要开发服务器。

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

依赖版本和架构决策见 [docs/architecture.md](docs/architecture.md)。每个模块验证后独立提交；代码文件不超过 600 行。
