import { extension } from '../shared/extension-api';
import type { BrowserItem } from '../shared/search';
import { defaultSettings, isSafeUrl, parseSettings, type Settings } from '../shared/settings';
import { getErrorMessage, type SearchResponse } from '../shared/messaging';

export async function loadSettings(): Promise<Settings> {
        const stored = await extension.storage.local.get('settings');
        const settings: unknown = stored.settings;
        return settings === undefined ? defaultSettings : parseSettings(settings);
}

export async function saveSettings(settings: Settings): Promise<void> {
        await extension.storage.local.set({ settings: parseSettings(settings) });
}

async function readTabs(): Promise<BrowserItem[]> {
        const tabs = await extension.tabs.query({});
        return tabs.flatMap((tab) =>
                tab.id !== undefined && tab.url
                        ? [
                                  {
                                          id: `tab:${tab.id}`,
                                          source: 'tabs',
                                          title: tab.title ?? tab.url,
                                          url: tab.url,
                                          tabId: tab.id,
                                  },
                          ]
                        : [],
        );
}
async function readBookmarks(text: string): Promise<BrowserItem[]> {
        if (!(await extension.permissions.contains({ permissions: ['bookmarks'] }))) return [];
        const bookmarks = text
                ? await extension.bookmarks.search(text)
                : await extension.bookmarks.getRecent(50);
        return bookmarks.flatMap((item) =>
                item.url
                        ? [
                                  {
                                          id: `bookmark:${item.id}`,
                                          source: 'bookmarks',
                                          title: item.title,
                                          url: item.url,
                                  },
                          ]
                        : [],
        );
}
async function readHistory(text: string): Promise<BrowserItem[]> {
        if (!(await extension.permissions.contains({ permissions: ['history'] }))) return [];
        const history = await extension.history.search({ text, maxResults: 100, startTime: 0 });
        return history.flatMap((item) =>
                item.url
                        ? [
                                  {
                                          id: `history:${item.id}`,
                                          source: 'history',
                                          title: item.title ?? item.url,
                                          url: item.url,
                                  },
                          ]
                        : [],
        );
}

export async function searchBrowser(text: string): Promise<SearchResponse> {
        const settings = await loadSettings();
        const sources = [
                {
                        label: '标签页',
                        read: () => (settings.sources.tabs ? readTabs() : Promise.resolve([])),
                },
                {
                        label: '书签',
                        read: () =>
                                settings.sources.bookmarks
                                        ? readBookmarks(text)
                                        : Promise.resolve([]),
                },
                {
                        label: '历史记录',
                        read: () =>
                                settings.sources.history ? readHistory(text) : Promise.resolve([]),
                },
        ];
        const outcomes = await Promise.allSettled(sources.map((source) => source.read()));
        const items: BrowserItem[] = [];
        const warnings: string[] = [];
        for (const [index, outcome] of outcomes.entries()) {
                if (outcome.status === 'fulfilled') items.push(...outcome.value);
                else
                        warnings.push(
                                `${sources[index]?.label ?? '数据'}读取失败：${getErrorMessage(outcome.reason)}`,
                        );
        }
        return { items, warnings };
}

export async function openDestination(options: {
        readonly url: string;
        readonly tabId?: number;
        readonly newTab: boolean;
        readonly originTabId?: number;
}): Promise<void> {
        if (!isSafeUrl(options.url)) throw new Error('只能打开 HTTP 或 HTTPS 地址。');
        if (options.tabId !== undefined && !options.newTab) {
                const tab = await extension.tabs.update(options.tabId, { active: true });
                if (!tab) throw new Error('标签页已关闭。');
                await extension.windows.update(tab.windowId, { focused: true });
                return;
        }
        if (options.newTab) {
                const origin =
                        options.originTabId === undefined
                                ? undefined
                                : await extension.tabs.get(options.originTabId);
                await extension.tabs.create({
                        url: options.url,
                        ...(origin ? { windowId: origin.windowId } : {}),
                });
                return;
        }
        const originTabId =
                options.originTabId ??
                (await extension.tabs.query({ active: true, currentWindow: true }))[0]?.id;
        if (originTabId === undefined) throw new Error('找不到当前标签页。');
        await extension.tabs.update(originTabId, { url: options.url });
}
