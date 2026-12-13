import { sendRequest, parseSearchResponse } from '../shared/messaging';
import { parseSettings } from '../shared/settings';
import type { JsonValue, PluginServices } from './api';
import { parseJson } from './validation';

export function createPluginServices(pluginId: string, signal: AbortSignal): PluginServices {
        async function call(operation: string, args: JsonValue = {}): Promise<unknown> {
                signal.throwIfAborted();
                const result = await sendRequest({
                        type: 'plugins:service',
                        pluginId,
                        operation,
                        args,
                });
                signal.throwIfAborted();
                return result;
        }
        return {
                storage: {
                        async get(key) {
                                return parseJson(await call('storage:get', { key }));
                        },
                        async set(key, value) {
                                await call('storage:set', { key, value });
                        },
                        async remove(key) {
                                await call('storage:remove', { key });
                        },
                },
                browser: {
                        async search(text) {
                                return parseSearchResponse(await call('browser:search', { text }))
                                        .items;
                        },
                        async open(url, newTab = true) {
                                await call('browser:open', { url, newTab });
                        },
                },
                async readSettings() {
                        return parseSettings(await call('settings:read'));
                },
                async openOptions() {
                        await call('options:open');
                },
                async fetchText(url) {
                        const result = await call('network:fetch', { url });
                        if (typeof result !== 'string') throw new Error('网络响应无效');
                        return result;
                },
        };
}
