import { extension } from '../shared/extension-api';
import { isRecord, isSafeUrl } from '../shared/settings';
import { loadSettings, openDestination, searchBrowser } from '../browser/repository';
import { checkShortcutConflicts, currentShortcut } from '../browser/shortcut-conflicts';
import { pluginManifests } from './catalog';
import type { Capability, JsonValue, PluginConfiguration } from './api';
import { parsePreferences } from './validation';
import { PluginStorage } from './storage';
import { recoverConfiguration, type ConfigurationSnapshot } from './configuration';

const pluginStorage = new PluginStorage({
        getAll: () => extension.storage.local.get(null),
        set: (key, value) => extension.storage.local.set({ [key]: value }),
        remove: (key) => extension.storage.local.remove(key),
});

export async function loadPluginSnapshot(): Promise<ConfigurationSnapshot> {
        const stored = await extension.storage.local.get('plugins');
        return recoverConfiguration(stored.plugins, pluginManifests);
}
export async function loadPluginConfiguration(): Promise<PluginConfiguration> {
        return (await loadPluginSnapshot()).configuration;
}
let saveQueue: Promise<void> = Promise.resolve();
export function savePluginPreferences(pluginId: string, value: unknown): Promise<void> {
        const manifest = pluginManifests.find((item) => item.id === pluginId);
        if (!manifest) return Promise.reject(new Error('插件不存在'));
        const preferences = parsePreferences(value, manifest);
        const operation = saveQueue.then(async () => {
                const configuration = await loadPluginConfiguration();
                const plugins = { ...configuration, [pluginId]: preferences };
                if (preferences.enabled)
                        checkShortcutConflicts(
                                (await loadSettings()).shortcuts,
                                plugins,
                                await currentShortcut(),
                        );
                await extension.storage.local.set({ plugins });
        });
        saveQueue = operation.catch(() => undefined);
        return operation;
}
export interface PluginServiceRequest {
        readonly pluginId: string;
        readonly operation: string;
        readonly args: JsonValue;
}
export async function callPluginService(
        request: PluginServiceRequest,
        originTabId?: number,
): Promise<unknown> {
        const manifest = pluginManifests.find((item) => item.id === request.pluginId);
        const configuration = await loadPluginConfiguration();
        if (!manifest || !configuration[request.pluginId]?.enabled) throw new Error('插件未启用');
        const requireCapability = (capability: Capability) => {
                if (!manifest.capabilities.includes(capability))
                        throw new Error(`插件未声明能力 ${capability}`);
        };
        const args = request.args;
        if (!isRecord(args)) throw new Error('插件服务参数无效');
        if (request.operation.startsWith('storage:')) {
                requireCapability('storage');
                if (typeof args.key !== 'string') throw new Error('存储键无效');
                if (request.operation === 'storage:get')
                        return pluginStorage.get(manifest.id, args.key);
                if (request.operation === 'storage:set') {
                        await pluginStorage.set(
                                manifest.id,
                                args.key,
                                args.value ?? null
                        );
                        return null;
                }
                if (request.operation === 'storage:remove') {
                        await pluginStorage.remove(manifest.id, args.key);
                        return null;
                }
        }
        if (request.operation === 'browser:search') {
                if (typeof args.text !== 'string' || args.text.length > 2048)
                        throw new Error('查询无效');
                const sources = (['tabs', 'bookmarks', 'history'] as const).filter((source) =>
                        manifest.capabilities.includes(`browser.${source}`),
                );
                if (!sources.length) throw new Error('插件未声明浏览数据能力');
                const response = await searchBrowser(args.text);
                return {
                        items: response.items.filter((item) => sources.includes(item.source)),
                        warnings: response.warnings,
                };
        }
        if (request.operation === 'browser:open') {
                requireCapability('browser.open');
                if (typeof args.url !== 'string' || typeof args.newTab !== 'boolean')
                        throw new Error('打开参数无效');
                await openDestination({
                        url: args.url,
                        newTab: args.newTab,
                        ...(originTabId === undefined ? {} : { originTabId }),
                });
                return null;
        }
        if (request.operation === 'settings:read') {
                requireCapability('settings.read');
                return loadSettings();
        }
        if (request.operation === 'options:open') {
                await extension.runtime.openOptionsPage();
                return null;
        }
        if (request.operation === 'network:fetch') {
                requireCapability('network');
                if (
                        typeof args.url !== 'string' ||
                        !isSafeUrl(args.url) ||
                        !manifest.origins?.includes(new URL(args.url).origin)
                )
                        throw new Error('请求地址不在插件 origin 声明中');
                const response = await fetch(args.url, {
                        credentials: 'omit',
                        redirect: 'error',
                        signal: AbortSignal.timeout(5000),
                });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const reader = response.body?.getReader();
                if (!reader) return '';
                const decoder = new TextDecoder();
                let size = 0;
                let text = '';
                try {
                        while (true) {
                                const chunk = await reader.read();
                                if (chunk.done) break;
                                size += chunk.value.byteLength;
                                if (size > 1_048_576) throw new Error('插件网络响应超过 1 MiB');
                                text += decoder.decode(chunk.value, { stream: true });
                        }
                        return text + decoder.decode();
                } finally {
                        await reader.cancel();
                }
        }
        throw new Error('未知插件服务');
}
