import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../../shared/settings';
import { getResults, parseQuery } from './model';

describe('@ 搜索引擎选择', () => {
        it('输入 @ 列出全部已配置引擎，不显示浏览器记录', () => {
                const results = getResults(
                        '@',
                        defaultSettings,
                        [
                        {
                                id: 'tab:1',
                                source: 'tabs',
                                title: '本地页面',
                                url: 'https://example.com/',
                        },
                ]
                );
                expect(results.map(({ title, kind }) => ({ title, kind }))).toEqual([
                        { title: 'Google', kind: 'engine' },
                        { title: 'Bing', kind: 'engine' },
                        { title: 'DuckDuckGo', kind: 'engine' },
                        { title: 'GitHub', kind: 'engine' },
                        { title: '百度', kind: 'engine' },
                ]);
        });
        it.each(['@gh', '@GitH', '@github'])('按名称或关键字筛选引擎 %s', (input) => {
                expect(
                        getResults(
                                input,
                                defaultSettings,
                                []
                        ).map((result) => result.title),
                ).toEqual(['GitHub']);
        });
        it.each(['@gh 中文 & react', '@GitHub 中文 & react'])(
                '空格后仅搜索指定引擎 %s',
                (input) => {
                        expect(getResults(
                                input,
                                defaultSettings,
                                []
                        )).toMatchObject([
                                {
                                        kind: 'search',
                                        title: '中文 & react',
                                        url: 'https://github.com/search?q=%E4%B8%AD%E6%96%87%20%26%20react',
                                },
                        ]);
                },
        );
        it('选定引擎后空查询不发起搜索', () => {
                expect(parseQuery('@gh ', defaultSettings)).toMatchObject({
                        text: '',
                        hasExplicitEngine: true,
                        engine: { id: 'github' },
                });
                expect(getResults(
                        '@gh ',
                        defaultSettings,
                        []
                )).toEqual([]);
        });
        it('未知引擎不退回默认搜索', () => {
                expect(getResults(
                        '@missing words',
                        defaultSettings,
                        []
                )).toEqual([]);
        });
        it('引擎列表包含用户配置的自定义引擎', () => {
                const settings = {
                        ...defaultSettings,
                        engines: [
                                ...defaultSettings.engines,
                                {
                                        id: 'docs',
                                        name: '文档',
                                        keyword: 'docs',
                                        template: 'https://example.com/?q={query}',
                                },
                        ],
                };
                expect(getResults(
                        '@文',
                        settings,
                        []
                )).toMatchObject([
                        { kind: 'engine', title: '文档', keyword: 'docs' },
                ]);
        });
});
