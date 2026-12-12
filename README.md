# Yumi M-x Search

使用 Emacs 风格键盘操作搜索网络、标签页、书签与历史记录的浏览器扩展。技术栈为 pnpm + React + TypeScript + Vite，使用 CRXJS 构建 Manifest V3 扩展。

提供网页内搜索面板、工具栏弹窗和搜索引擎设置页。扩展不会替换浏览器原生地址栏；当前候选来自本地浏览器数据，不请求搜索引擎的在线联想接口。

## 安装与构建

```sh
pnpm install
pnpm build:all
```

- Chromium / Chrome / Edge：在扩展管理页开启开发者模式，加载 `dist/chromium/`。Chrome 地址为 `chrome://extensions`。
- Firefox：在 `about:debugging#/runtime/this-firefox` 点击“临时载入附加组件”，选择 `dist/firefox/manifest.json`。临时安装会在浏览器重启后移除。

开发时执行 `pnpm dev`（Chromium）或 `pnpm dev:firefox`（Firefox），加载对应产物目录并保持 Vite 运行。正式构建不需要开发服务器。

Firefox 使用独立后台脚本配置和原生 Promise API；当前环境已验证双浏览器构建与 Chromium 运行，尚未完成 Firefox 实机验证。暂定 Firefox ID 为 `yumi-mx-search@example.com`，首次提交到 Firefox 商店前应确定最终 ID。

## 使用

在普通网页按 `Alt+X` 打开或关闭面板，也可点击工具栏扩展图标。浏览器内部页面、商店页面等可能禁止注入，此时使用工具栏弹窗。快捷键冲突时可在浏览器扩展快捷键管理中修改。

| 输入示例                                       | 行为                                       |
| ---------------------------------------------- | ------------------------------------------ |
| `react`                                        | 使用默认引擎搜索，同时显示匹配的浏览器数据 |
| `@`                                            | 列出搜索引擎，用方向键或 C-n / C-p 选择    |
| `@gh react`                                    | 使用 GitHub 搜索                           |
| `@g 中文` / `@b 中文` / `@d 中文` / `@bd 中文` | 使用 Google / Bing / DuckDuckGo / 百度     |
| `% 项目`                                       | 只查找已打开的标签页                       |
| `* 文档`                                       | 只查找书签                                 |
| `# 昨天`                                       | 只查找历史记录                             |
| `example.com`                                  | 提供直接打开网址的候选                     |

输入 `@` 后可按引擎名称或关键字筛选，按空格、Tab、Enter 或点击候选确认，再输入搜索词。输入完整的 `@gh 搜索词` 也可以。搜索结果按 Enter 始终在新标签页打开；只有引擎、没有搜索词时不会打开页面。原有 `gh 搜索词` 写法仍然可用。标签页筛选前缀改为 `%`。

设置页支持新增、编辑、删除引擎和选择默认引擎。搜索地址须为含 `{query}` 的 HTTP(S) 地址，例如 `https://example.com/search?q={query}`；关键字必须唯一。修改后点击“保存设置”。

## 快捷键

`C` 表示 Ctrl，`M` 表示 Alt。面板内支持：

| 按键                         | 行为                                          |
| ---------------------------- | --------------------------------------------- |
| `C-n` / `C-p`、方向下 / 上   | 选择下一个 / 上一个结果                       |
| `Enter` / `Alt+Enter`        | 搜索新建标签页；其他结果按配置 / 新标签页打开 |
| `Tab`                        | 确认引擎候选或将当前网址候选补全到输入框      |
| `Escape` / `C-g`             | 关闭面板                                      |
| `C-a` / `C-e`                | 移至行首 / 行尾                               |
| `C-b` / `C-f`                | 前移 / 后移一个字符                           |
| `M-b` / `M-f`                | 前移 / 后移一个词                             |
| `C-h` / `C-d`                | 删除前一个 / 后一个字符                       |
| `C-k` / `C-u`                | 剪切至行尾 / 行首                             |
| `C-w`、`M-Backspace` / `M-d` | 剪切前一个 / 后一个词                         |
| `C-y`                        | 恢复最近一次剪切内容                          |

剪切缓冲区仅属于当前面板，不读写系统剪贴板。中文输入法组词期间不处理面板快捷键。

## 权限与数据

- `storage`：在本机保存引擎和偏好设置。
- `tabs`：读取已打开标签页的标题和网址，并切换标签页。
- `activeTab`、`scripting`：用户触发后向当前页面注入搜索面板。
- `bookmarks`、`history`：可选权限，在设置页分别授权或撤销；关闭搜索来源不会自动撤销权限。

浏览器候选在本地读取和匹配。选择网络搜索时，搜索词会放入配置的搜索引擎 URL 并打开该网址。历史候选最多读取 100 条，空查询最近书签最多 50 条，最终结果最多显示 40 项。只支持打开不含用户名或密码的 HTTP(S) 地址。

## 开发检查

```sh
pnpm check
pnpm build:firefox
pnpm test:e2e
```

端到端测试默认使用 `/usr/bin/chromium`；其他安装位置通过 `CHROMIUM_PATH` 指定。运行前先生成 `dist/chromium/`。每个测试使用独立临时浏览器配置，不读取日常浏览数据。

网页注入测试复制构建产物，并仅为本地测试域增加权限；正式产物没有该权限。测试验证面板注入、关闭、重复注入和焦点恢复，不覆盖操作系统级 `Alt+X` 命令派发。该快捷键、真实权限确认弹窗和 Firefox 运行仍需有界面浏览器验证。

构建可能出现 CRXJS 的 `inlineDynamicImports` 被 `codeSplitting: false` 忽略提示；当前构建成功，生成的独立网页脚本已通过 Chromium 注入测试。

依赖版本和架构决策见 [docs/architecture.md](docs/architecture.md)，格式要求见 [docs/coding-style.md](docs/coding-style.md)。每个模块验证后独立提交；手写代码使用 8 空格缩进，每个代码文件不超过 600 行。
