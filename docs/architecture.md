# Architecture and technology choices

## Goals and scope

Yumi M-x Search uses pnpm, React, TypeScript, and Vite to provide an Emacs-style browser search experience. Separate Manifest V3 builds for Chromium and Firefox provide an in-page palette, a toolbar popup, and a settings page. Browser extensions cannot directly replace the native address bar.

## Dependency evaluation

Stable versions, release dates, peer dependencies, and upstream READMEs were checked against the npm registry on December 12, 2026:

| Component           | Choice         | Rationale                                                                                                                                      |
| ------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| React / React DOM   | 19.3.1         | Stable at the time of evaluation.                                                                                                              |
| Vite                | 8.4.2          | Stable at the time of evaluation.                                                                                                              |
| TypeScript          | 6.0.3          | typescript-eslint 8.75 supports `<6.1`, so 7.0.2 was deferred.                                                                                 |
| CRXJS               | 3.0.0          | Released September 24, 2026; declares Vite 8 compatibility and uses the existing Vite configuration.                                           |
| WXT                 | Not adopted    | Version 0.21.5 was released October 26, 2026 and the project is maintained, but this extension does not need additional framework conventions. |
| React Compiler      | 1.0.0          | Stable Babel implementation; the Rust compiler listed by plugin-react was experimental.                                                        |
| ESLint              | 9.39.5         | eslint-plugin-react 7.37.5 did not declare ESLint 10 compatibility.                                                                            |
| Vitest / Playwright | 5.1.2 / 1.66.0 | Test pure logic and critical workflows in a real browser.                                                                                      |

Sources: `https://registry.npmjs.org/<package>`, [CRXJS](https://github.com/crxjs/chrome-extension-tools), and the [Vite React plugin documentation](https://github.com/vitejs/vite-plugin-react/tree/main/packages/plugin-react). These versions reflect the evaluation date; check them again before adding or upgrading dependencies.

## Structure

Code is organized by feature, such as search and settings. Pure domain logic is separate from React and browser APIs. Browser APIs are accessed through adapters, and messages are validated at context boundaries. React manages small amounts of local state, with no separate global state library or UI framework. Styles use plain CSS.

The palette is injected on demand using `activeTab` and `scripting`, avoiding persistent access to all websites. Users grant bookmark and history permissions in Settings. The base installation requests only the permissions needed for tabs, storage, and palette injection.

## Plugin architecture

Plugin API v1 is defined in `src/plugins/api.ts` and covers contributions, configuration, events, and services. `runtime.ts` manages each palette's plugin lifecycle and reversible registrations. `search.ts` composes input transforms, providers, and result processing; `tasks.ts` handles cooperative cancellation and timeouts. The plugin runtime does not depend on React or browser APIs.

`client.ts` and `services.ts` connect the frontend to background services, which validate plugin state, capabilities, and arguments. `usePluginHost.ts` handles configuration changes and palette unmounting; `slots.tsx` and `PluginSettings.tsx` handle declarative UI and settings. Shared JSON and result types live in `src/shared/`; the core search model does not depend on plugin implementations.

Plugins are bundled through `catalog.ts`, are disabled by default, and add no runtime dependencies or browser permissions. Bundling trusted code is compatible with the current Manifest V3 build; capability declarations are not a sandbox for untrusted code. See the [plugin development guide](plugins.md) for the full contract, limitations, and examples.

## Build and verification

Chromium uses a service worker, while Firefox uses a background module script. The runtime uses the native Promise-based `browser` or `chrome` API as appropriate. Build output goes to `dist/chromium/` and `dist/firefox/`. The project runs automated Chromium browser tests; the shortcut and no-HTML fallback were also verified in Firefox 140.0 and 162.0.2.

The standalone CRXJS IIFE build needs an explicit `process.env.NODE_ENV` definition. Without it, React would read a Node.js global that does not exist on web pages. Vite defines it based on the build or development mode, and the page injection tests cover this regression.

The language checker and build target use ESNext. Verify that newer APIs are available in the target browsers before adopting them.
