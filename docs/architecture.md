# 技术选型记录

## 目标与边界

使用 pnpm、React、TypeScript、Vite 实现 Emacs 风格浏览器搜索。为 Chromium 和 Firefox 分别生成 Manifest V3 产物，提供网页内面板、工具栏弹窗和设置页面。浏览器不允许扩展直接替换原生地址栏。

## 依赖调研

2026-12-12 通过 npm registry 查询稳定版本、发布时间、peerDependencies 和官方 README：

| 组件                | 选型           | 依据                                                              |
| ------------------- | -------------- | ----------------------------------------------------------------- |
| React / React DOM   | 19.3.1         | 当前稳定版                                                        |
| Vite                | 8.4.2          | 当前稳定版                                                        |
| TypeScript          | 6.0.3          | typescript-eslint 8.75 支持 `<6.1`，暂不采用最新 7.0.2            |
| CRXJS               | 3.0.0          | 2026-09-24 发布，声明兼容 Vite 8，直接沿用 Vite 配置              |
| WXT                 | 未采用         | 0.21.5 于 2026-10-26 发布，仍在维护，但当前不需要额外框架约定     |
| React Compiler      | 1.0.0          | 稳定 Babel 实现；暂不采用 plugin-react 标记为实验性的 Rust 编译器 |
| ESLint              | 9.39.5         | eslint-plugin-react 7.37.5 尚未声明兼容 ESLint 10                 |
| Vitest / Playwright | 5.1.2 / 1.66.0 | 纯逻辑测试及真实扩展关键流程测试                                  |

查询来源：`https://registry.npmjs.org/<package>`、[CRXJS](https://github.com/crxjs/chrome-extension-tools)、[Vite React 插件文档](https://github.com/vitejs/vite-plugin-react/tree/main/packages/plugin-react)。版本信息只代表此次查询，后续增加或升级依赖时重新核对。

## 结构

按搜索、设置功能划分，纯领域逻辑与 React、Chrome API 分离。浏览器 API 集中在适配层，跨上下文通信在边界校验。小规模本地状态使用 React，不额外引入全局状态库或 UI 框架。样式使用原生 CSS。

按需使用 activeTab + scripting 注入面板，避免申请所有网站的持久访问权。历史和书签权限由用户在设置页主动授予；基础安装仅申请标签页、存储和面板注入所需权限。

## 影响

保留标准 Vite 工作流和较少的运行时依赖。Chromium 使用 service worker，Firefox 使用模块后台脚本；运行时适配原生 `browser` / `chrome` Promise API。构建输出分别为 `dist/chromium/` 和 `dist/firefox/`，当前已通过两种构建和 Chromium 自动化运行测试，Firefox 尚待实机验证。

CRXJS 的独立 IIFE 构建需要显式传入 `process.env.NODE_ENV`，否则 React 会在网页中访问不存在的 Node.js 全局变量。Vite 配置按构建或开发模式定义该值，网页注入测试覆盖这一回归。

使用 ESNext 语言检查和构建目标，遵循现代 ECMAScript 写法；使用的新 API 仍须在目标浏览器中验证。
