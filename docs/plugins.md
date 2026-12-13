# 插件开发 API v1

插件是随扩展静态构建的可信 TypeScript 模块。开发者通过统一的贡献注册、生命周期事件和宿主服务扩展功能；用户在设置页逐个启用、配置和停用。当前不提供远程脚本安装、插件市场或独立后台插件进程。

## 接入一个插件

1. 在 `src/plugins/bundled/` 新建模块，从 `../api` 导入 `definePlugin`。
2. 在 `src/plugins/catalog.ts` 导入模块，并加入 `bundledPlugins`。
3. 执行 `pnpm check`、`pnpm build:firefox` 和 `pnpm test:e2e`，重新加载浏览器扩展。
4. 在设置页启用插件并保存。输入 `>` 可列出已启用插件的动作。

下面的插件不需要宿主能力，用命令或快捷键在输入框插入当前时间：

```ts
import { definePlugin } from '../api';

export const clock = definePlugin({
        manifest: {
                id: 'clock',
                name: '时间工具',
                description: '插入当前 ISO 时间',
                version: '1.0.0',
                apiVersion: 1,
                capabilities: [],
                keybindings: [{ type: 'keybinding', id: 'now', key: 'Alt+Shift+t', action: 'now' }],
        },
        activate(context) {
                context.register({
                        type: 'action',
                        id: 'now',
                        title: '插入当前时间',
                        description: 'ISO 8601 时间',
                        execute() {
                                return { query: new Date().toISOString() };
                        },
                });

        },
});
```

完整示例见 `src/plugins/bundled/developer-tools.ts`。启用后输入 `uuid`、`> uuid`，或在搜索输入框按 `Alt+Shift+u`；它演示 Provider、动作、主题、界面插槽、配置和持久存储。

## Manifest 与配置

公共类型集中在 `src/plugins/api.ts`。Manifest 必须包含 `id`、`name`、`description`、`version`、`apiVersion`、`capabilities`。

- 插件与贡献 ID 使用小写字母开头的字母、数字或连字符，长度不超过 64；插件 ID 在静态目录中唯一。
- 当前支持 `apiVersion: 1`；插件版本使用 `1.0.0` 这样的三段数字。
- `settings` 声明字段的 `id`、`label`、`type` 和 `default`，支持 `text`、`boolean`、`number`。字符串最多 2048 字符，数字须有限。
- `context.settings` 是本次激活的配置快照。保存配置后，已打开面板释放旧运行时并重新激活启用的插件。
- 可选 `dependencies` 是插件 ID 到最低三段数字版本的映射，例如 `{ base: '1.2.0' }`。宿主按依赖顺序激活；缺失、循环、版本不足或未启用的依赖会阻塞消费者，不自动替用户启用依赖。停用依赖时先释放消费者。
- 新插件默认停用。停用保留配置和插件数据。设置页可以恢复默认配置并停用，保存后生效；配置损坏时仅对应插件安全停用，读取过程不覆盖原数据。

## 贡献类型

`context.register(contribution)` 返回可重复调用的注销函数。贡献按插件 ID、类型和贡献 ID 命名空间隔离；重复贡献使本次激活失败并回滚。同名注销函数只移除自身注册的项。

| type         | 用途             | 契约                                                                                                      |
| ------------ | ---------------- | --------------------------------------------------------------------------------------------------------- |
| `action`     | 可执行命令       | `execute(args, invocation)` 返回 `{ query?, message?, close? }` 或无返回值                                |
| `provider`   | 增加搜索候选     | `provide(invocation)` 返回至多 100 个 `{ id, title, description, action, args? }`；动作必须属于同一个插件 |
| `input`      | 输入别名与转换   | `transform(invocation)` 返回新查询字符串，最多 2048 字符                                                  |
| `pipeline`   | 调整已有候选     | `transform(results, invocation)` 可排序、过滤或修改标题与描述，不能增加新 ID 或改变导航地址、动作与参数   |
| `keybinding` | 搜索输入框快捷键 | `key` 如 `Alt+Shift+t`，绑定插件自身 `action`，可携带 JSON `args`                                         |
| `engine`     | 临时增加搜索引擎 | `engine` 包含名称、关键字和含 `{query}` 的 HTTP(S) 模板；用户已有关键字优先                               |
| `theme`      | 调整面板配色     | `tokens` 支持 `surface`、`accent`、`muted`、`border`，值为六位十六进制颜色                                |
| `ui`         | 声明式界面插槽   | `slot` 支持 `toolbar`、`status`、`preview`；提供 `title`、`text` 和可选 `action` 按钮                     |

界面插槽渲染文本，不接收 HTML、React 组件或任意 CSS。`preview` 当前是声明式静态插槽，不包含选中结果上下文。主题 token 按贡献顺序应用，后注册的同名 token 优先。普通内置外观允许插件覆盖这些 token；用户选择“纯色”时，优先使用用户的底色及自动适配的文字颜色，插件主题 token 不覆盖它。内置外观直接由应用提供，无需注册插件。

快捷键使用至少一个 `Alt`、`Ctrl`、`Shift`、`Meta` 修饰键和一个字符，不支持按键序列及 `+` 字符。宿主编辑、导航和开关按键受保护；插件之间相同组合键冲突时后激活插件回滚。绑定仅在搜索输入框生效，无法覆盖浏览器或系统未派发给页面的保留快捷键。

推荐在 Manifest 的 `keybindings` 声明默认绑定，宿主在激活成功时统一注册。用户可在插件设置中修改组合键或留空禁用，保存后重新加载运行时；禁用绑定不影响命令和按钮。配置中的 `keybindings` 以贡献 ID 为键，字符串覆盖默认值，`null` 禁用，省略使用默认值。恢复默认会同时清除覆盖并停用插件，需保存生效。不要再用 `context.register` 重复注册同一个声明；仅动态注册且未在 Manifest 声明的绑定不会出现在设置表单中。

## 查询与执行流程

输入经过 80 ms 防抖后依次执行：

1. 按注册顺序运行输入转换。
2. 解析引擎和来源前缀，读取核心浏览器候选。
3. 普通查询并行运行各 Provider，合并插件与核心候选。
4. 按注册顺序运行结果管线，去重并最多保留 40 项。

`>` 进入命令模式，按插件 ID、动作 ID 和标题过滤，只显示动作，不调用 Provider。以 `@`、`%`、`*`、`#` 开头的输入也不调用 Provider。Provider 候选通过动作执行；打开地址应在动作中调用 `context.services.browser.open()`。

`invocation` 包含当前查询和任务 `signal`。同一插件可以用 `context.execute(action, args, invocation)` 组合动作并传递查询与取消信号；省略第三个参数时查询为空。未提供跨插件动作调用。

动作可声明 `validateArgs(args)`，所有入口都在执行前调用它。该函数返回校验或规范化后的 JSON，抛错会阻止动作执行。

每个异步回调默认有 5 秒期限；查询变化、插件停用或面板关闭会取消对应等待。转换、Provider 或管线失败会记录诊断并保留其他来源；同一贡献连续三次执行抛错或超时后暂停，重新打开面板可重试。正常取消不计为故障，成功执行会清零连续失败次数。返回数据校验失败会丢弃数据并报告，但当前不计入连续执行失败。动作错误显示在面板中。诊断最多保留 30 条，不持久化，并可即时查看而不重新触发搜索。

结果管线接收候选副本，宿主只接受已有 ID 的标题和描述修改。插件应把参数视为只读，不依赖直接修改对象。

## 宿主服务与能力

服务入口为 `context.services`。后台逐次检查插件启用状态与能力声明，校验请求参数。以下声明不会自动增加浏览器 manifest 权限，也不会代替用户授予书签、历史等可选权限。

| 服务                         | capability                                               | 行为                                                                           |
| ---------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `storage.get/set/remove`     | `storage`                                                | 每插件命名空间的本地 JSON 存储；不存在返回 `null`，单项 UTF-8 JSON 最多 64 KiB |
| `browser.search(text)`       | `browser.tabs` / `browser.bookmarks` / `browser.history` | 只返回已声明来源，还受用户搜索来源设置与浏览器权限约束                         |
| `browser.open(url, newTab?)` | `browser.open`                                           | 打开不含凭据的 HTTP(S) 地址，默认新标签页                                      |
| `readSettings()`             | `settings.read`                                          | 读取宿主搜索设置，不提供直接修改服务                                           |
| `fetchText(url)`             | `network`                                                | 还须在 `origins` 声明精确 HTTP(S) origin                                       |
| `openOptions()`              | 无                                                       | 打开扩展设置页                                                                 |

存储键使用 1–80 个字母、数字、下划线或连字符。每插件最多 100 个键、总量 1 MiB（按键与 JSON 的 UTF-8 字节估算），单项 64 KiB；同插件写入和删除串行执行，失败不会堵塞后续操作。JSON 不支持函数、非有限数字或超过 20 层嵌套。

网络服务禁用凭据和重定向，5 秒超时，响应最多 1 MiB，只返回文本。`origins` 示例为 `https://example.com`，不含路径或通配符。当前扩展没有新增站点访问权限：跨源请求仍受浏览器 CORS 或已有 host 权限约束，仅声明 `network` 和 `origins` 不保证请求成功。

## 生命周期与资源

每个面板实例拥有独立运行时。打开多个面板会多次激活插件，因此不要假设 `activate()` 是扩展全局单例。

- 激活失败会删除该插件全部贡献、取消任务并释放资源，其他插件继续激活。贡献在激活完成后才统一发布；等待插件激活时核心搜索仍可使用。
- `context.onEvent(listener)` 监听 `panel:open`、`panel:close`、`query:change`、`results:change`、`action:complete`；返回注销函数。事件当前仅包含类型与查询，面板开关事件查询为空。
- `context.onDispose(cleanup)` 注册同步清理函数，停用时逆序调用。定时器、原生事件监听等自行创建的资源都应在这里清理。
- `context.signal` 表示本次激活生命周期；`invocation.signal` 还包含单次调用的取消与超时。异步工作应检查并传递该 signal。
- 运行时会清理已注册贡献与监听；旧激活上下文不能在同名插件重启后重新注册贡献。

取消是协作式的：用户修改输入会取消当前动作，旧结果不会覆盖新输入；取消终止宿主等待并通知插件，不能强制打断同步死循环，也不能撤回已发送到后台的写入、打开网址或网络请求。插件不得忽略取消后继续修改界面或启动新的工作。

## 信任边界与测试

插件与宿主一起构建、运行，API 能力声明用于约束服务调用和审查行为，**不是隔离恶意代码的安全沙箱**。可信插件仍可能直接访问所在 JavaScript 环境；因此只接入审查过的代码，不使用 `eval` 或下载并执行远程脚本。

扩展点保持框架无关，React 只负责宿主显示和设置表单。面板的“插件运行状态”可查看激活状态、阻塞原因、贡献数量和诊断。

`src/plugins/testing.ts` 导出 `createPluginTestHost({ plugins, configuration?, services? })`，可在 Vitest 中直接运行插件，无需浏览器。默认使用每插件隔离的内存存储，其他浏览器及网络服务明确拒绝；它用于测试插件行为，不替代后台权限与配额测试。使用 `host.execute(pluginId, action, args)` 调用动作，在 `finally` 中 `host.dispose()`。示例见 `testing.test.ts`。

也可以直接创建 `PluginRuntime`，注入服务实现，验证贡献、取消、回滚与结果行为；参考 `runtime.test.ts`、`dependencies.test.ts` 和 `tasks.test.ts`。关键用户路径参考 `tests/e2e/plugins.spec.ts`，包括配置持久化、即时停用、命令、快捷键和能力拒绝。
