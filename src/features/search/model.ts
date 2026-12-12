import { isSafeUrl, type SearchEngine, type Settings } from '../../shared/settings';

import type { BrowserItem, Source } from '../../shared/search';
export type { BrowserItem } from '../../shared/search';
export interface OpenResult {
        readonly id: string;
        readonly kind: Source | 'search' | 'url';
        readonly title: string;
        readonly description: string;
        readonly url: string;
        readonly tabId?: number;
}
export interface EngineResult {
        readonly id: string;
        readonly kind: 'engine';
        readonly title: string;
        readonly description: string;
        readonly keyword: string;
}
export type SearchResult = OpenResult | EngineResult;
export interface ParsedQuery {
        readonly text: string;
        readonly engine: SearchEngine;
        readonly hasExplicitEngine: boolean;
        readonly source: Source | undefined;
        readonly engineSelection: string | undefined;
}
const sourcePrefixes: Readonly<Record<string, Source>> = {
        '%': 'tabs',
        '*': 'bookmarks',
        '#': 'history',
};

export function parseQuery(input: string, settings: Settings): ParsedQuery {
        const query = input.trimStart();
        const first = query[0];
        const source = first ? sourcePrefixes[first] : undefined;
        const text = source ? query.slice(1).trim() : query.trim();
        const isEnginePrefix = query.startsWith('@');
        const search = isEnginePrefix ? query.slice(1) : query;
        const keyword = /^(\S+)\s/u.exec(search)?.[1]?.toLocaleLowerCase();
        const explicit = source
                ? undefined
                : (settings.engines.find((engine) => engine.keyword === keyword) ??
                  (isEnginePrefix
                          ? settings.engines.find(
                                    (engine) => engine.name.toLocaleLowerCase() === keyword,
                            )
                          : undefined));
        const engine =
                explicit ??
                settings.engines.find((item) => item.id === settings.defaultEngineId) ??
                settings.engines[0];
        if (!engine) throw new Error('至少需要一个搜索引擎');
        return {
                text: explicit ? search.replace(/^\S+\s+/u, '').trim() : text,
                engine,
                hasExplicitEngine: !!explicit,
                source,
                engineSelection:
                        isEnginePrefix && !explicit ? search.trim().toLocaleLowerCase() : undefined,
        };
}

export function buildSearchUrl(engine: SearchEngine, query: string): string {
        const url = engine.template.replaceAll('{query}', encodeURIComponent(query));
        if (!isSafeUrl(url)) throw new Error('搜索引擎地址必须使用 HTTP 或 HTTPS');
        return url;
}

export function detectUrl(input: string): string | undefined {
        const text = input.trim();
        if (!text || /\s/u.test(text)) return undefined;
        const hasScheme = /^[a-z][a-z\d+.-]*:\/\//iu.test(text);
        if (
                !hasScheme &&
                !/^(localhost|\[[\da-f:]+\]|[\w-]+(?:\.[\w-]+)+)(?::\d+)?(?:[/?#]|$)/iu.test(text)
        )
                return undefined;
        const candidate = hasScheme ? text : `https://${text}`;
        return isSafeUrl(candidate) ? new URL(candidate).href : undefined;
}

function scoreItem(item: BrowserItem, query: string): number {
        if (!query) return item.source === 'tabs' ? 30 : item.source === 'bookmarks' ? 20 : 10;
        const title = item.title.toLocaleLowerCase();
        const url = item.url.toLocaleLowerCase();
        const words = query.toLocaleLowerCase().split(/\s+/u);
        if (!words.every((word) => title.includes(word) || url.includes(word))) return -1;
        return (
                (title === query.toLocaleLowerCase() ? 100 : 0) +
                (title.startsWith(query.toLocaleLowerCase()) ? 40 : 0) +
                (item.source === 'tabs' ? 20 : item.source === 'bookmarks' ? 10 : 0)
        );
}

export function getResults(
        input: string,
        settings: Settings,
        items: readonly BrowserItem[],
): readonly SearchResult[] {
        const parsed = parseQuery(input, settings);
        const filter = parsed.engineSelection;
        if (filter !== undefined) {
                return settings.engines
                        .filter(
                                (engine) =>
                                        engine.keyword.includes(filter) ||
                                        engine.name.toLocaleLowerCase().includes(filter),
                        )
                        .map((engine) => ({
                                id: `engine:${engine.id}`,
                                kind: 'engine',
                                title: engine.name,
                                description: `@${engine.keyword} · 空格确认后输入搜索词`,
                                keyword: engine.keyword,
                        }));
        }
        const results: OpenResult[] = [];
        const url =
                !parsed.source && !parsed.hasExplicitEngine ? detectUrl(parsed.text) : undefined;
        if (url)
                results.push({
                        id: 'navigate',
                        kind: 'url',
                        title: parsed.text,
                        description: '直接打开网址',
                        url,
                });
        if (parsed.text && !parsed.source)
                results.push({
                        id: `search:${parsed.engine.id}`,
                        kind: 'search',
                        title: parsed.text,
                        description: `使用 ${parsed.engine.name} 搜索`,
                        url: buildSearchUrl(parsed.engine, parsed.text),
                });
        if (parsed.hasExplicitEngine) return results;
        const matches = items
                .filter(
                        (item) =>
                                settings.sources[item.source] &&
                                (!parsed.source || item.source === parsed.source) &&
                                isSafeUrl(item.url),
                )
                .map((item) => ({ item, score: scoreItem(item, parsed.text) }))
                .filter((match) => match.score >= 0)
                .toSorted((a, b) => b.score - a.score);
        const seen = new Set<string>();
        for (const { item } of matches) {
                const identity = item.source === 'tabs' ? item.id : item.url;
                if (seen.has(identity)) continue;
                seen.add(identity);
                results.push({
                        id: item.id,
                        kind: item.source,
                        title: item.title || item.url,
                        description: item.url,
                        url: item.url,
                        ...(item.tabId === undefined ? {} : { tabId: item.tabId }),
                });
                if (results.length >= 40) break;
        }
        return results;
}
