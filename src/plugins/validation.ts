import { isRecord, isSafeUrl } from '../shared/settings';
import type {
        Contribution,
        JsonValue,
        PluginConfiguration,
        PluginManifest,
        PluginPreferences,
} from './api';

export function validId(value: unknown): value is string {
        return typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value);
}
export function parseManifest(value: PluginManifest): PluginManifest {
        if (
                !validId(value.id) ||
                value.apiVersion !== 1 ||
                !value.name ||
                !/^\d+\.\d+\.\d+$/u.test(value.version)
        )
                throw new Error('插件标识、版本或 API 版本无效');
        const capabilities = [
                'storage',
                'browser.tabs',
                'browser.bookmarks',
                'browser.history',
                'browser.open',
                'settings.read',
                'network',
        ];
        if (!value.capabilities.every((capability) => capabilities.includes(capability)))
                throw new Error('未知插件能力');
        for (const origin of value.origins ?? []) {
                if (!isSafeUrl(origin) || new URL(origin).origin !== origin)
                        throw new Error('网络权限必须是完整 HTTP(S) origin');
        }
        for (const [id, minimum] of Object.entries(value.dependencies ?? {})) {
                if (!validId(id) || id === value.id || !/^\d+\.\d+\.\d+$/u.test(minimum))
                        throw new Error('插件依赖声明无效');
        }
        const bindingIds = new Set<string>();
        for (const binding of value.keybindings ?? []) {
                validateContribution(binding);
                if (binding.type !== 'keybinding' || bindingIds.has(binding.id))
                        throw new Error('快捷键声明重复或无效');
                bindingIds.add(binding.id);
        }
        const fields = new Set<string>();
        for (const field of value.settings ?? []) {
                if (
                        !validId(field.id) ||
                        fields.has(field.id) ||
                        !field.label ||
                        typeof field.default !== (field.type === 'text' ? 'string' : field.type)
                )
                        throw new Error('插件配置声明无效');
                fields.add(field.id);
        }
        return value;
}
export function parsePreferences(value: unknown, manifest: PluginManifest): PluginPreferences {
        if (!isRecord(value) || typeof value.enabled !== 'boolean' || !isRecord(value.settings))
                throw new Error('插件配置无效');
        const settings: Record<string, string | boolean | number> = {};
        for (const field of manifest.settings ?? []) {
                const item = value.settings[field.id] ?? field.default;
                if (
                        (typeof item !== 'string' &&
                                typeof item !== 'boolean' &&
                                typeof item !== 'number') ||
                        typeof item !== typeof field.default ||
                        (typeof item === 'string' && item.length > 2048) ||
                        (typeof item === 'number' && !Number.isFinite(item))
                )
                        throw new Error(`配置项 ${field.label} 无效`);
                settings[field.id] = item;
        }
        const keybindings: Record<string, string | null> = {};
        if (value.keybindings !== undefined) {
                if (!isRecord(value.keybindings)) throw new Error('快捷键配置无效');
                for (const binding of manifest.keybindings ?? []) {
                        const key = value.keybindings[binding.id];
                        if (key === undefined) continue;
                        if (key !== null && typeof key !== 'string')
                                throw new Error('快捷键配置无效');
                        if (key !== null) validateContribution({ ...binding, key });
                        keybindings[binding.id] = key;
                }
        }
        return {
                enabled: value.enabled,
                settings,
                ...(Object.keys(keybindings).length ? { keybindings } : {}),
        };
}
export function parseConfiguration(
        value: unknown,
        manifests: readonly PluginManifest[],
): PluginConfiguration {
        if (value !== undefined && !isRecord(value)) throw new Error('插件配置存储损坏');
        return Object.fromEntries(
                manifests.map((manifest) => [
                        manifest.id,
                        parsePreferences(
                                isRecord(value)
                                        ? (value[manifest.id] ?? { enabled: false, settings: {} })
                                        : { enabled: false, settings: {} },
                                manifest,
                        ),
                ]),
        );
}
export function parseJson(value: unknown, depth = 0): JsonValue {
        if (depth > 20) throw new Error('数据嵌套过深');
        if (value === null || typeof value === 'boolean' || typeof value === 'string') return value;
        if (typeof value === 'number' && Number.isFinite(value)) return value;
        if (Array.isArray(value)) return value.map((item: unknown) => parseJson(item, depth + 1));
        if (isRecord(value))
                return Object.fromEntries(
                        Object.entries(value).map(([key, item]) => [
                                key,
                                parseJson(item, depth + 1),
                        ]),
                );
        throw new Error('插件数据必须为 JSON');
}
export function normalizeKey(key: string): string {
        const parts = key.split('+');
        const letter = parts.pop()?.toLowerCase();
        if (
                !letter ||
                letter.length !== 1 ||
                !parts.length ||
                parts.some((part) => !['Alt', 'Ctrl', 'Shift', 'Meta'].includes(part)) ||
                new Set(parts).size !== parts.length
        )
                throw new Error('快捷键使用 Alt+Shift+x 等格式');
        return [...parts.toSorted(), letter].join('+');
}
const reserved = new Set([
        'Alt+n',
        'Alt+p',
        'Alt+x',
        'Ctrl+g',
        ...'aebfhdkuwy'.split('').map((key) => `Ctrl+${key}`),
        'Alt+b',
        'Alt+f',
        'Alt+d',
]);
export function validateContribution(contribution: Contribution): void {
        if (!validId(contribution.id)) throw new Error('贡献 ID 无效');
        switch (contribution.type) {
                case 'action':
                        if (
                                !contribution.title ||
                                typeof contribution.execute !== 'function' ||
                                (contribution.validateArgs !== undefined &&
                                        typeof contribution.validateArgs !== 'function')
                        )
                                throw new Error('动作无效');
                        break;
                case 'provider':
                        if (typeof contribution.provide !== 'function')
                                throw new Error('Provider 无效');
                        break;
                case 'input':
                case 'pipeline':
                        if (typeof contribution.transform !== 'function')
                                throw new Error('处理管线无效');
                        break;
                case 'keybinding':
                        if (
                                !validId(contribution.action) ||
                                reserved.has(normalizeKey(contribution.key))
                        )
                                throw new Error('快捷键与宿主保留按键冲突');
                        break;
                case 'engine':
                        if (
                                !contribution.engine.name ||
                                !/^[a-z0-9-]{1,16}$/u.test(contribution.engine.keyword) ||
                                !contribution.engine.template.includes('{query}') ||
                                !isSafeUrl(
                                        contribution.engine.template.replaceAll('{query}', 'test'),
                                )
                        )
                                throw new Error('插件搜索引擎无效');
                        break;
                case 'theme':
                        for (const [token, color] of Object.entries(contribution.tokens)) {
                                if (
                                        !['surface', 'accent', 'muted', 'border'].includes(token) ||
                                        !/^#[\da-f]{6}$/iu.test(color)
                                )
                                        throw new Error('主题仅支持六位十六进制颜色');
                        }
                        break;
                case 'ui':
                        if (
                                !['toolbar', 'status', 'preview'].includes(contribution.slot) ||
                                !contribution.title ||
                                typeof contribution.text !== 'string'
                        )
                                throw new Error('界面贡献无效');
                        break;
                default:
                        throw new Error('未知贡献类型');
        }
}
