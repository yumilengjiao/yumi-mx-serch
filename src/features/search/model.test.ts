import { describe, expect, it } from 'vitest';
import { defaultSettings, parseSettings } from '../../shared/settings';
import { buildSearchUrl, detectUrl, getResults, parseQuery, type BrowserItem } from './model';

const tab: BrowserItem = {
        id: 'tab:7',
        source: 'tabs',
        title: 'React 文档',
        url: 'https://react.dev/',
        tabId: 7,
};

describe('搜索查询', () => {
        it('旧设置下直接访问网址默认新建标签页，独立于搜索和书签偏好', () => {
                const legacy = {
                        ...defaultSettings,
                        urlInNewTab: undefined,
                        searchInNewTab: false,
                        openInNewTab: false,
                };
                expect(parseSettings(legacy)).toMatchObject({
                        urlInNewTab: true,
                        searchInNewTab: false,
                        openInNewTab: false,
                });
                expect(parseSettings({ ...defaultSettings, urlInNewTab: false }).urlInNewTab).toBe(
                        false,
                );
                expect(() => parseSettings({ ...legacy, urlInNewTab: 'false' })).toThrow();
        });
        it('旧设置默认在新标签页搜索，书签打开方式保持独立', () => {
                const legacy = {
                        ...defaultSettings,
                        searchInNewTab: undefined,
                        openInNewTab: false,
                };
                expect(parseSettings(legacy)).toMatchObject({
                        searchInNewTab: true,
                        openInNewTab: false,
                });
                expect(
                        parseSettings({ ...legacy, searchInNewTab: false, openInNewTab: true }),
                ).toMatchObject({ searchInNewTab: false, openInNewTab: true });
                expect(() => parseSettings({ ...legacy, searchInNewTab: 'false' })).toThrow();
        });
        it('通过关键字选择引擎并编码中文和特殊字符', () => {
                const parsed = parseQuery('gh 中文 & react', defaultSettings);
                expect(buildSearchUrl(parsed.engine, parsed.text)).toBe(
                        'https://github.com/search?q=%E4%B8%AD%E6%96%87%20%26%20react',
                );
        });
        it('未识别的关键字保留为默认引擎的查询文本', () => {
                expect(parseQuery('unknown react', defaultSettings)).toMatchObject({
                        text: 'unknown react',
                        engine: { id: 'google' },
                        hasExplicitEngine: false,
                });
        });
        it.each([
                ['example.com/path', 'https://example.com/path'],
                ['http://localhost:3000', 'http://localhost:3000/'],
                ['hello world', undefined],
                ['javascript:alert(1)', undefined],
                ['data:text/html,test', undefined],
                ['https://user:pass@example.com', undefined],
        ])('识别安全网址 %s', (input, expected) => {
                expect(detectUrl(input ?? '')).toBe(expected);
        });
        it('标签页限定查询仅返回匹配的标签页', () => {
                const results = getResults(
                        '% react',
                        defaultSettings,
                        [
                        tab,
                        { ...tab, id: 'bookmark:1', source: 'bookmarks' },
                ]
                );
                expect(results).toEqual([
                        {
                                id: 'tab:7',
                                kind: 'tabs',
                                title: 'React 文档',
                                description: 'https://react.dev/',
                                url: 'https://react.dev/',
                                tabId: 7,
                        },
                ]);
        });
        it('相同网址优先保留书签且过滤危险地址', () => {
                const results = getResults(
                        '',
                        defaultSettings,
                        [
                        {
                                id: 'h:1',
                                source: 'history',
                                title: '历史',
                                url: 'https://example.com/',
                        },
                        {
                                id: 'b:1',
                                source: 'bookmarks',
                                title: '书签',
                                url: 'https://example.com/',
                        },
                        {
                                id: 'b:2',
                                source: 'bookmarks',
                                title: '危险',
                                url: 'javascript:alert(1)',
                        },
                ]
                );
                expect(results.map((result) => result.id)).toEqual(['b:1']);
        });
        it('显式搜索引擎不会混入浏览器记录', () => {
                expect(
                        getResults(
                                'gh react',
                                defaultSettings,
                                [tab]
                        ).map((result) => result.kind),
                ).toEqual(['search']);
        });
        it('关闭标签页来源后不返回标签页', () => {
                expect(
                        getResults(
                                '% react',
                                {
                                        ...defaultSettings,
                                        sources: { ...defaultSettings.sources, tabs: false },
                                },
                                [tab],
                        ),
                ).toEqual([]);
        });
});

describe('设置边界', () => {
        it('拒绝重复关键字', () => {
                expect(() =>
                        parseSettings({
                                ...defaultSettings,
                                engines: defaultSettings.engines.map((engine) => ({
                                        ...engine,
                                        keyword: 'same',
                                })),
                        }),
                ).toThrow('搜索引擎的 ID 和关键字必须唯一');
        });
        it('拒绝缺少占位符的搜索地址', () => {
                expect(() =>
                        parseSettings({
                                ...defaultSettings,
                                engines: [
                                        {
                                                id: 'x',
                                                keyword: 'x',
                                                name: 'X',
                                                template: 'https://example.com/',
                                        },
                                ],
                        }),
                ).toThrow('设置格式无效');
        });
        it('拒绝损坏的存储数据', () => {
                expect(() => parseSettings({ version: 1, engines: null })).toThrow('设置格式无效');
        });
        it('接受默认设置并保留所有配置', () => {
                expect(parseSettings(defaultSettings)).toEqual(defaultSettings);
        });
});
