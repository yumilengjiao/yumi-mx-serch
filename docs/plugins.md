# Plugin Development API v1

Plugins are trusted TypeScript modules bundled with the extension. They extend the palette through a common API for contributions, lifecycle events, and host services. Users enable, configure, and disable plugins individually in Settings. The extension does not install remote scripts, provide a plugin marketplace, or run plugins in separate background processes.

## Add a plugin

1. Create a module in `src/plugins/bundled/` and import `definePlugin` from `../api`.
2. Import the module in `src/plugins/catalog.ts` and add it to `bundledPlugins`.
3. Run `pnpm check`, `pnpm build:firefox`, and `pnpm test:e2e`, then reload the extension.
4. Enable the plugin in Settings and save. Type `>` in the palette to list actions from enabled plugins.

This plugin inserts the current time through a command or shortcut and requires no host capabilities:

```ts
import { definePlugin } from '../api';

export const clock = definePlugin({
        manifest: {
                id: 'clock',
                name: 'Clock Tools',
                description: 'Insert the current ISO timestamp',
                version: '1.0.0',
                apiVersion: 1,
                capabilities: [],
                keybindings: [{ type: 'keybinding', id: 'now', key: 'Alt+Shift+t', action: 'now' }],
        },
        activate(context) {
                context.register({
                        type: 'action',
                        id: 'now',
                        title: 'Insert current time',
                        description: 'ISO 8601 timestamp',
                        execute() {
                                return { query: new Date().toISOString() };
                        },
                });
        },
});
```

For a complete example, see `src/plugins/bundled/developer-tools.ts`. Enable it and type `uuid` or `> uuid`, or press `Alt+Shift+u` in the search input. It demonstrates providers, actions, themes, UI slots, settings, and persistent storage.

## Manifest and configuration

Public types are defined in `src/plugins/api.ts`. The manifest requires `id`, `name`, `description`, `version`, `apiVersion`, and `capabilities`.

- Plugin and contribution IDs start with a lowercase letter and contain only lowercase letters, digits, or hyphens, up to 64 characters. Plugin IDs must be unique in the bundled catalog.
- The supported API version is `apiVersion: 1`. Plugin versions use three numeric components, such as `1.0.0`.
- `settings` declares fields with `id`, `label`, `type`, and `default`. Supported types are `text`, `boolean`, and `number`. Strings are limited to 2,048 characters, and numbers must be finite.
- `context.settings` is a snapshot for the current activation. Saving settings disposes the previous runtime in open palettes and reactivates enabled plugins.
- Optional `dependencies` maps plugin IDs to minimum three-part versions, for example `{ base: '1.2.0' }`. The host activates plugins in dependency order. Missing, cyclic, outdated, or disabled dependencies block dependent plugins; the host does not enable dependencies automatically. Disabling a dependency disposes its dependents first.
- New plugins are disabled by default. Disabling a plugin preserves its settings and data. Resetting a plugin in Settings restores its defaults and disables it after saving. Invalid configuration disables only the affected plugin, without overwriting the stored data when read.

## Contribution types

`context.register(contribution)` returns an unregister function that can be called more than once. Contributions are namespaced by plugin ID, type, and contribution ID. Duplicate registrations fail activation and roll it back. Each unregister function removes only its own registration.

| Type         | Purpose                              | Contract                                                                                                                                                |
| ------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `action`     | Executable command                   | `execute(args, invocation)` returns `{ query?, message?, close? }` or nothing.                                                                          |
| `provider`   | Add search results                   | `provide(invocation)` returns up to 100 items shaped as `{ id, title, description, action, args? }`. The action must belong to the same plugin.         |
| `input`      | Query aliases and transforms         | `transform(invocation)` returns a replacement query of up to 2,048 characters.                                                                          |
| `pipeline`   | Adjust existing results              | `transform(results, invocation)` can reorder, filter, or edit titles and descriptions. It cannot add IDs or change destinations, actions, or arguments. |
| `keybinding` | Search input shortcut                | A `key` such as `Alt+Shift+t` binds a plugin action and may include JSON `args`.                                                                        |
| `engine`     | Add a search engine for this runtime | `engine` provides a name, keyword, and HTTP(S) template containing `{query}`. User-configured keywords take precedence.                                 |
| `theme`      | Change palette colors                | `tokens` accepts six-digit hex colors for `surface`, `accent`, `muted`, and `border`.                                                                   |
| `ui`         | Declarative UI slot                  | `slot` accepts `toolbar`, `status`, or `preview`. Each contribution provides `title`, `text`, and an optional `action` button.                          |

UI slots render plain text, not HTML, React components, or arbitrary CSS. `preview` is static and does not receive the selected result. Theme tokens apply in registration order; the last token with a given name wins. Plugins can override tokens in standard built-in themes, but the solid-color appearance uses the user's background and automatically chosen text color instead. Built-in appearances do not require a plugin.

Shortcuts use one character and at least one `Alt`, `Ctrl`, `Shift`, or `Meta` modifier. Key sequences and the `+` character are not supported. Host editing, navigation, and toggle shortcuts are reserved. If two plugins register the same shortcut, the plugin activated later rolls back. Bindings apply only in the search input and cannot override shortcuts the browser or OS does not send to the page.

Declare default shortcuts in the manifest's `keybindings` list so the host can register them after successful activation. Users can override a shortcut or leave it blank to disable it; saving reloads the runtime. Disabling a binding does not disable commands or buttons. Configuration entries are keyed by contribution ID: a string overrides the default, `null` disables it, and an omitted value uses the default. Resetting clears overrides and disables the plugin after saving. Do not register manifest bindings again with `context.register`. Bindings registered only at runtime do not appear in Settings.

## Query and action flow

After an 80 ms debounce, the palette:

1. Runs input transforms in registration order.
2. Parses engine and source prefixes and reads built-in browser results.
3. Runs providers in parallel for ordinary queries and merges their results with the built-in results.
4. Runs result pipelines in registration order, removes duplicates, and keeps up to 40 results.

`>` enters command mode. It filters by plugin ID, action ID, and title, and shows only actions without calling providers. Inputs starting with `@`, `%`, `*`, or `#` also skip providers. Provider results invoke actions. To open a URL, call `context.services.browser.open()` from the action.

`invocation` contains the current query and a task cancellation `signal`. Use `context.execute(action, args, invocation)` to compose actions within the same plugin and pass along the query and cancellation signal. If the third argument is omitted, the query is empty. The API does not support calling another plugin's actions.

An action can declare `validateArgs(args)`. Every entry point runs it before invoking the action. It returns validated or normalized JSON; throwing prevents the action from running.

Asynchronous callbacks have a five-second deadline by default. A query change, plugin deactivation, or palette closure cancels the corresponding wait. Transform, provider, and pipeline failures are recorded as diagnostics without hiding other sources. If the same contribution throws or times out three times in a row, it is suspended until the palette is reopened. Normal cancellation does not count as a failure, and success resets the counter. Invalid returned data is discarded and reported but does not count toward execution failures. Action errors appear in the palette. The diagnostic view updates without rerunning search and keeps up to 30 entries in memory.

Result pipelines receive copies of existing candidates. Apart from ordering or filtering, the host accepts only title and description changes for existing IDs. Treat input objects as read-only.

## Host services and capabilities

Services are available under `context.services`. The background validates request arguments, plugin enablement, and declared capabilities on every call. These declarations do not add browser manifest permissions or replace user consent for bookmarks, history, or other optional permissions.

| Service                      | Capability                                               | Behavior                                                                                                   |
| ---------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `storage.get/set/remove`     | `storage`                                                | Per-plugin local JSON storage. Missing values return `null`; each item is limited to 64 KiB of UTF-8 JSON. |
| `browser.search(text)`       | `browser.tabs` / `browser.bookmarks` / `browser.history` | Returns only declared sources, subject to user settings and browser permissions.                           |
| `browser.open(url, newTab?)` | `browser.open`                                           | Opens HTTP(S) URLs without embedded credentials; defaults to a new tab.                                    |
| `readSettings()`             | `settings.read`                                          | Reads host search settings without allowing edits.                                                         |
| `fetchText(url)`             | `network`                                                | Also requires an exact HTTP(S) origin in `origins`.                                                        |
| `openOptions()`              | None                                                     | Opens the extension settings page.                                                                         |

Storage keys contain 1–80 letters, digits, underscores, or hyphens. Each plugin can store up to 100 keys and 1 MiB in total, estimated from the UTF-8 sizes of keys and JSON values, with a 64 KiB limit per item. Writes and deletions are serialized per plugin; a failure does not block later operations. JSON does not support functions, non-finite numbers, or more than 20 levels of nesting.

Network requests omit credentials, reject redirects, time out after five seconds, and return text only, up to 1 MiB. An origin looks like `https://example.com`, with no path or wildcard. This service adds no host permissions. Cross-origin requests still depend on CORS or existing host permissions; declaring `network` and `origins` alone does not guarantee success.

## Lifecycle and resources

Each palette instance has its own runtime. Opening multiple palettes can activate a plugin multiple times; do not treat `activate()` as a global singleton.

- Failed activation removes all of the plugin's contributions, cancels tasks, and releases resources. Other plugins continue activating. Contributions become visible only after activation succeeds; built-in search works while plugins are activating.
- `context.onEvent(listener)` subscribes to `panel:open`, `panel:close`, `query:change`, `results:change`, and `action:complete`, and returns an unsubscribe function. Events include only the type and query; panel open and close use an empty query.
- `context.onDispose(cleanup)` registers synchronous cleanup callbacks, called in reverse order on disposal. Clean up resources such as timers and native event listeners here.
- `context.signal` covers the activation lifetime. `invocation.signal` also covers cancellation and timeouts for an individual call. Check and pass along the relevant signal in asynchronous work.
- The runtime removes registered contributions and listeners. An old activation context cannot register new contributions after that plugin restarts.

Cancellation is cooperative. Changing the query cancels the current action so an old result cannot overwrite new input. Cancellation stops the host from waiting and notifies the plugin; it cannot interrupt a synchronous infinite loop or undo a write, navigation, or network request already sent to the background. Do not update the UI or start new work after cancellation.

## Trust boundary and testing

Plugins are built and run with the host. Capability declarations govern service calls and aid review; **they do not sandbox malicious code**. Trusted plugins may still access their JavaScript environment directly. Bundle only reviewed code, do not use `eval`, and do not download and execute remote scripts.

Extension points are framework-independent. React renders the host UI and settings forms. The palette's plugin diagnostics view shows activation status, blocking reasons, contribution counts, and diagnostics.

`src/plugins/testing.ts` exports `createPluginTestHost({ plugins, configuration?, services? })` for running plugins in Vitest without a browser. By default, it provides isolated in-memory storage per plugin and explicitly denies other browser and network services. It tests plugin behavior but does not replace background permission and quota tests. Invoke actions with `host.execute(pluginId, action, args)` and call `host.dispose()` in `finally`. See `testing.test.ts` for examples.

You can also instantiate `PluginRuntime` with injected services to verify contributions, cancellation, rollback, and result behavior. See `runtime.test.ts`, `dependencies.test.ts`, and `tasks.test.ts`. The critical user flows in `tests/e2e/plugins.spec.ts` cover configuration persistence, immediate deactivation, commands, shortcuts, and denied capabilities.
