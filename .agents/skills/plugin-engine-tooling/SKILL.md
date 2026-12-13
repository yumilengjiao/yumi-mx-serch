---
name: plugin-engine-tooling
description: 为 TypeScript 浏览器扩展项目设计、选择和集成插件引擎相关库、开发工具与 Agent Skills。适用于开发插件运行时、扩展 API、贡献注册、Provider、Action、Hook、事件总线、生命周期、权限隔离、浏览器扩展通信、测试和开发工作流时。不要把具体产品功能直接等同于底层模块；优先选择少量通用机制并组合实现。
---

# Plugin Engine Tooling

## 目标

帮助开发者为 TypeScript 浏览器扩展项目选择合适的插件系统依赖、开发框架和 Agent Skills，并指导它们如何协同工作。

本 Skill 面向一个键盘驱动的浏览器搜索与命令项目。项目可能包含搜索 Provider、命令、快捷键、主题、UI 组件、事件、工作流、AI 工具和浏览器 API 集成。

核心原则：

> 不要为了每一种产品功能分别引入一套专用框架。优先建立通用插件运行时，再用少量稳定的原语组合出具体功能。

## 何时使用

在以下任务中使用本 Skill：

- 评估插件系统相关 npm 包或框架。
- 设计 Plugin Runtime、Extension API 或 Plugin Context。
- 实现贡献注册、发现、调度和注销。
- 选择 Hook、事件总线、Schema 校验或跨上下文通信方案。
- 规划插件生命周期、权限边界和沙箱。
- 选择浏览器扩展开发、测试或安全审计 Skills。
- 为 AI 编程 Agent 建立项目专用插件架构规范。

如果任务只是实现一个普通业务组件，且不涉及插件机制，不必强行应用本 Skill。

## 设计原则

1. **功能分类不等于底层模块划分。** Search、Command、Theme、Workflow、AI 是产品场景，不意味着每个场景都需要独立引擎。
2. **先抽象共性，再引入依赖。** 从真实用例提炼 Registry、Provider、Action、Pipeline、Event、Context、Storage、Permission 和 Lifecycle。
3. **优先轻量组合。** 不要仅因为某个大型框架提供了很多功能就引入它。
4. **类型语义必须清晰。** 可以共享注册与调度基础设施，但 Provider、Action、UI Contribution 等仍应有各自明确的输入输出类型。
5. **注册必须可撤销。** 插件停用时，应清理其注册项、事件监听、快捷键、UI 挂载和其他资源。
6. **声明与执行分离。** Manifest、权限声明和扩展点元数据应可校验；运行时函数和组件由宿主管理。
7. **权限由宿主管理。** 插件只能通过受控服务访问浏览器能力。
8. **先核实再添加依赖。** 实施前检查项目当前框架、依赖版本、Manifest 版本、构建方式和浏览器目标；必要时查阅最新官方文档。

## 推荐工具与依赖

### 1. 插件 Hook 与生命周期：Hookable

- 包名：`hookable`
- 项目：<https://github.com/unjs/hookable>
- 适用：异步扩展钩子、生命周期钩子、前置/后置处理、串行或并行 Hook。
- 推荐程度：优先评估，适合作为轻量 Hook 层。
- 不负责：完整插件加载器、权限系统、插件市场或安全沙箱。

适合的场景：
- 插件启用前后钩子。
- 搜索开始、搜索完成等扩展钩子。
- 允许插件参与宿主定义的处理流程。

注意：Hookable 的 Hook 与通用事件总线不是同一概念。Hook 更适合宿主定义的执行扩展点。

### 2. Hook 执行模型参考：Tapable

- 包名：`tapable`
- 项目：<https://github.com/webpack/tapable>
- 适用：研究 Webpack 的插件钩子分类和执行模型。
- 推荐用途：学习 Sync、AsyncSeries、AsyncParallel、Waterfall、Bail 等 Hook 语义。
- 默认不建议直接作为浏览器扩展插件运行时依赖。

重要限制：Tapable 的部分实现涉及动态代码生成。Manifest V3 扩展环境对远程代码和动态执行有严格限制，采用前必须检查所用版本的实现、构建产物和目标环境 CSP。优先把它作为架构参考，而不是未经验证地引入。

### 3. 事件总线：mitt

- 包名：`mitt`
- 项目：<https://github.com/developit/mitt>
- 适用：轻量事件发布订阅。
- 推荐程度：适合简单的进程内事件通知。

适合的场景：
- 搜索框打开或关闭。
- 输入变化、结果选中。
- 插件状态变化。
- 页面上下文更新。

注意：
- 事件总线不应替代 Action 执行模型。
- 应定义事件名称、载荷类型和订阅清理机制。
- 不要把所有请求响应都设计成事件；需要返回值、错误和取消语义的操作应使用明确的函数或 Action 接口。

### 4. Schema 与运行时校验：Zod

- 包名：`zod`
- 官方文档：<https://zod.dev/>
- 项目：<https://github.com/colinhacks/zod>
- 推荐程度：强烈推荐。

适合的场景：
- Plugin Manifest 校验。
- 插件配置校验。
- Action 参数校验。
- Provider 输入输出校验。
- 外部消息载荷校验。
- 版本迁移前后的数据验证。

示例：

```ts
import { z } from "zod";

export const PluginManifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string(),
  apiVersion: z.string(),
  permissions: z.array(z.string()).default([]),
});

export type PluginManifest = z.infer<
  typeof PluginManifestSchema
>;
```

不要只依赖 TypeScript 类型保护外部输入。来自插件包、存储、网络或跨上下文消息的数据都应在运行时校验。

### 5. 浏览器扩展框架：WXT

- 官方网站：<https://wxt.dev/>
- 项目：<https://github.com/wxt-dev/wxt>
- 适用：浏览器扩展工程结构、入口管理、构建、开发体验和多浏览器适配。
- 推荐程度：如果项目尚未选定扩展构建框架，优先评估。

WXT 是扩展工程框架，不是插件引擎。不要把 WXT 的扩展入口或模块机制误认为应用内部的第三方插件 API。

如果项目已经使用其他稳定框架，不要只为采用插件引擎而迁移。

### 6. 跨扩展上下文通信：@webext-core/messaging

- 相关项目：<https://github.com/wxt-dev/webext-core>
- 适用：Background、Popup、Options、Content Script 等扩展上下文之间的类型化消息通信。
- 推荐程度：确实存在跨上下文通信需求时再引入。

使用前确认当前包名、API、兼容版本和安装方式，以仓库及官方文档为准。不要因为存在多个通信封装就同时引入多个。

备选研究对象：
- `webext-bridge`：<https://github.com/serversideup/webext-bridge>

选择时比较：
- 是否支持当前 Manifest 版本。
- 是否支持目标浏览器。
- 是否有请求/响应与错误传播。
- 是否提供类型安全。
- 是否支持消息超时和取消。
- 是否维护活跃。

### 7. 安全隔离研究：SES / Endo

- 项目：<https://github.com/endojs/endo>
- SES 文档：<https://docs.endojs.org/modules/ses.html>
- 适用：研究 JavaScript Compartment、能力安全和受限执行环境。
- 推荐程度：高级阶段研究，不建议在第一版直接依赖。

SES 不是完整的插件市场安全方案。仍需设计：
- 插件代码来源与完整性验证。
- 插件可获得的能力集合。
- 宿主对象和敏感 API 的暴露边界。
- 消息协议和数据校验。
- CPU、内存和执行时间限制。
- 错误隔离和资源回收。

不能把“没有暴露某个全局对象”当作完整沙箱保证。

### 8. 测试工具：Vitest 与 Playwright

- Vitest：<https://vitest.dev/>
- Playwright：<https://playwright.dev/>

建议分工：
- Vitest：Registry、Hook、事件、参数校验、生命周期、权限判定等单元测试。
- Playwright：浏览器扩展 UI、快捷键交互、搜索流程和真实浏览器行为测试。

浏览器扩展测试需要根据 Chromium、Firefox 等目标环境选择对应启动和加载扩展的方式；不要假设普通网页 E2E 配置可以直接覆盖扩展 API。

### 8. 测试工具：Vitest 与 Playwright

### 9. 设计思路参考 -> references/browser-search-plugin-system.md
