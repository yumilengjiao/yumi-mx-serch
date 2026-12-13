import type { JsonValue, PluginConfiguration, PluginDefinition, PluginServices } from './api';
import { PluginRuntime } from './runtime';
import { parseConfiguration } from './validation';

export interface PluginTestHost {
        readonly runtime: PluginRuntime;
        execute(
                pluginId: string,
                action: string,
                args?: JsonValue,
        ): ReturnType<PluginRuntime['execute']>;
        dispose(): void;
}
// Browser-independent host: only explicitly injected services may produce effects.
export async function createPluginTestHost(options: {
        readonly plugins: readonly PluginDefinition[];
        readonly configuration?: PluginConfiguration;
        readonly services?: (pluginId: string, signal: AbortSignal) => PluginServices;
}): Promise<PluginTestHost> {
        const runtime = new PluginRuntime();
        const storage = new Map<string, Map<string, JsonValue>>();
        const unavailable = (): Promise<never> => Promise.reject(new Error('测试宿主未提供此服务'));
        const defaults = Object.fromEntries(
                options.plugins.map((plugin) => [
                        plugin.manifest.id,
                        { enabled: true, settings: {} },
                ]),
        );
        const configuration = parseConfiguration(
                options.configuration ?? defaults,
                options.plugins.map((plugin) => plugin.manifest),
        );
        await runtime.start(
                options.plugins,
                configuration,
                options.services ??
                        ((id, signal) => {
                                const manifest = options.plugins.find(
                                        (plugin) => plugin.manifest.id === id,
                                )?.manifest;
                                const values = storage.get(id) ?? new Map<string, JsonValue>();
                                storage.set(id, values);
                                const check = () => {
                                        signal.throwIfAborted();
                                        if (!manifest?.capabilities.includes('storage'))
                                                throw new Error('插件未声明能力 storage');
                                };
                                return {
                                        storage: {
                                                get(key) {
                                                        check();
                                                        return Promise.resolve(
                                                                structuredClone(
                                                                        values.get(key) ?? null,
                                                                ),
                                                        );
                                                },
                                                set(key, value) {
                                                        check();
                                                        values.set(key, structuredClone(value));
                                                        return Promise.resolve();
                                                },
                                                remove(key) {
                                                        check();
                                                        values.delete(key);
                                                        return Promise.resolve();
                                                },
                                        },
                                        browser: { search: unavailable, open: unavailable },
                                        readSettings: unavailable,
                                        openOptions: unavailable,
                                        fetchText: unavailable,
                                };
                        }),
        );
        return {
                runtime,
                execute(
                        pluginId,
                        action,
                        args = null
                ) {
                        return runtime.execute({
                                pluginId,
                                action,
                                args,
                                query: '',
                                signal: new AbortController().signal,
                        });
                },
                dispose() {
                        runtime.dispose();
                },
        };
}
