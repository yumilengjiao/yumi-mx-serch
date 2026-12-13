import { defaultShortcuts, parseShortcuts, type KeyboardShortcuts } from './shortcuts';

export interface SearchEngine {
        readonly id: string;
        readonly name: string;
        readonly keyword: string;
        readonly template: string;
}

export interface Settings {
        readonly version: 1;
        readonly engines: readonly SearchEngine[];
        readonly defaultEngineId: string;
        readonly searchInNewTab: boolean;
        readonly urlInNewTab: boolean;
        readonly openInNewTab: boolean;
        readonly shortcuts: KeyboardShortcuts;
        readonly sources: {
                readonly tabs: boolean;
                readonly bookmarks: boolean;
                readonly history: boolean;
        };
}

export const defaultSettings: Settings = {
        version: 1,
        engines: [
                {
                        id: 'google',
                        name: 'Google',
                        keyword: 'g',
                        template: 'https://www.google.com/search?q={query}',
                },
                {
                        id: 'bing',
                        name: 'Bing',
                        keyword: 'b',
                        template: 'https://www.bing.com/search?q={query}',
                },
                {
                        id: 'duckduckgo',
                        name: 'DuckDuckGo',
                        keyword: 'd',
                        template: 'https://duckduckgo.com/?q={query}',
                },
                {
                        id: 'github',
                        name: 'GitHub',
                        keyword: 'gh',
                        template: 'https://github.com/search?q={query}',
                },
                {
                        id: 'baidu',
                        name: '百度',
                        keyword: 'bd',
                        template: 'https://www.baidu.com/s?wd={query}',
                },
        ],
        defaultEngineId: 'google',
        searchInNewTab: true,
        urlInNewTab: true,
        openInNewTab: false,
        shortcuts: defaultShortcuts,
        sources: { tabs: true, bookmarks: true, history: true },
};

export function isRecord(value: unknown): value is Record<string, unknown> {
        return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isSafeUrl(value: string): boolean {
        try {
                const url = new URL(value);
                return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
        } catch {
                return false;
        }
}

function isEngine(value: unknown): value is SearchEngine {
        return (
                isRecord(value) &&
                typeof value.id === 'string' &&
                value.id.length > 0 &&
                typeof value.name === 'string' &&
                value.name.trim().length > 0 &&
                value.name.length <= 80 &&
                typeof value.keyword === 'string' &&
                /^[a-z0-9-]{1,16}$/u.test(value.keyword) &&
                typeof value.template === 'string' &&
                value.template.length <= 2048 &&
                value.template.includes('{query}') &&
                isSafeUrl(value.template)
        );
}

export function parseSettings(value: unknown): Settings {
        if (
                !isRecord(value) ||
                value.version !== 1 ||
                !Array.isArray(value.engines) ||
                value.engines.length === 0 ||
                value.engines.length > 30 ||
                !value.engines.every(isEngine) ||
                typeof value.defaultEngineId !== 'string' ||
                (value.searchInNewTab !== undefined && typeof value.searchInNewTab !== 'boolean') ||
                (value.urlInNewTab !== undefined && typeof value.urlInNewTab !== 'boolean') ||
                typeof value.openInNewTab !== 'boolean' ||
                !isRecord(value.sources) ||
                typeof value.sources.tabs !== 'boolean' ||
                typeof value.sources.bookmarks !== 'boolean' ||
                typeof value.sources.history !== 'boolean'
        ) {
                throw new Error(
                        '设置格式无效，请检查搜索引擎名称、关键字和包含 {query} 的 HTTP(S) 地址。',
                );
        }
        const engines = value.engines;
        if (
                new Set(engines.map((engine) => engine.id)).size !== engines.length ||
                new Set(engines.map((engine) => engine.keyword)).size !== engines.length ||
                !engines.some((engine) => engine.id === value.defaultEngineId)
        ) {
                throw new Error('搜索引擎的 ID 和关键字必须唯一，默认引擎必须存在。');
        }
        return {
                version: 1,
                engines,
                defaultEngineId: value.defaultEngineId,
                searchInNewTab: value.searchInNewTab ?? true,
                urlInNewTab: value.urlInNewTab ?? defaultSettings.urlInNewTab,
                openInNewTab: value.openInNewTab,
                shortcuts: parseShortcuts(value.shortcuts),
                sources: {
                        tabs: value.sources.tabs,
                        bookmarks: value.sources.bookmarks,
                        history: value.sources.history,
                },
        };
}
