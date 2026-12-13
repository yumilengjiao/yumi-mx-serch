import { describe, expect, it } from 'vitest';
import { PluginRuntime } from './runtime';
import { collectResults, extendSettings, transformInput } from './search';
import {
        definePlugin,
        type PluginContext,
        type PluginDefinition,
        type PluginServices,
} from './api';
import { defaultSettings } from '../shared/settings';
import { parseConfiguration, parseManifest } from './validation';

function plugin(activate: PluginDefinition['activate'], id = 'example'): PluginDefinition {
        return definePlugin({
                manifest: {
                        id,
                        name: id,
                        description: '',
                        version: '1.0.0',
                        apiVersion: 1,
                        capabilities: [],
                },
                activate,
        });
}
function services(): PluginServices {
        const unavailable = (): Promise<never> => Promise.reject(new Error('服务未授权'));
        return {
                storage: { get: unavailable, set: unavailable, remove: unavailable },
                browser: { search: unavailable, open: unavailable },
                readSettings: unavailable,
                openOptions: unavailable,
                fetchText: unavailable,
        };
}
async function start(definitions: readonly PluginDefinition[]): Promise<PluginRuntime> {
        const runtime = new PluginRuntime();
        const configuration = Object.fromEntries(
                definitions.map((definition) => [
                        definition.manifest.id,
                        { enabled: true, settings: {} },
                ]),
        );
        await runtime.start(
                definitions,
                configuration,
                services
        );
        return runtime;
}
function invocation(query: string) {
        return { query, signal: new AbortController().signal };
}
const action = {
        type: 'action',
        id: 'hello',
        title: 'Hello',
        description: '示例',
        execute: () => ({ message: 'hello' }),
} as const;

describe('插件生命周期与贡献', () => {
        it('停用撤销所有贡献、事件和资源，并拒绝继续调用', async () => {
                const events: string[] = [];
                const cleanup: string[] = [];
                const runtime = await start([
                        plugin((context) => {
                                context.register(action);
                                context.register({
                                        type: 'ui',
                                        id: 'status',
                                        slot: 'status',
                                        title: 'Status',
                                        text: 'Ready',
                                });
                                context.onEvent((event) => events.push(event.type));
                                context.onDispose(() => cleanup.push('disposed'));
                        }),
                ]);
                runtime.emit({ type: 'panel:open', query: '' });
                runtime.disable('example');
                runtime.emit({ type: 'panel:close', query: '' });
                expect(runtime.contributions).toEqual([]);
                expect(events).toEqual(['panel:open']);
                expect(cleanup).toEqual(['disposed']);
                await expect(
                        runtime.execute({
                                ...invocation(''),
                                pluginId: 'example',
                                action: 'hello',
                                args: null,
                        }),
                ).rejects.toThrow('插件动作不存在或已停用');
        });
        it('激活失败回滚贡献，其他插件仍能执行', async () => {
                const runtime = await start([
                        plugin((context) => {
                                context.register(action);
                                throw new Error('activation failed');
                        }),
                        plugin((context) => {
                                context.register(action);
                        }, 'healthy'),
                ]);
                expect(runtime.contributions.map((entry) => entry.pluginId)).toEqual(['healthy']);
                expect(runtime.diagnostics).toContain('example: activation failed');
                await expect(
                        runtime.execute({
                                ...invocation(''),
                                pluginId: 'healthy',
                                action: 'hello',
                                args: null,
                        }),
                ).resolves.toEqual({ message: 'hello' });
                runtime.dispose();
        });
        it('激活完成前不发布贡献，失败时不泄露部分注册', async () => {
                const gate = Promise.withResolvers<void>();
                const entered = Promise.withResolvers<void>();
                const runtime = new PluginRuntime();
                const task = runtime.start(
                        [
                                plugin(async (context) => {
                                        context.register(action);
                                        entered.resolve();
                                        await gate.promise;
                                }),
                        ],
                        { example: { enabled: true, settings: {} } },
                        services,
                );
                await entered.promise;
                expect(runtime.contributions).toEqual([]);
                gate.resolve();
                await task;
                expect(runtime.contributions.map((entry) => entry.value.id)).toEqual(['hello']);
                runtime.dispose();
        });
        it('默认停用，不执行插件代码', async () => {
                let activated = false;
                const definition = plugin(() => {
                        activated = true;
                });
                const runtime = new PluginRuntime();
                await runtime.start(
                        [definition],
                        parseConfiguration(undefined, [definition.manifest]),
                        services,
                );
                expect(activated).toBe(false);
                expect(runtime.contributions).toEqual([]);
        });
        it('重复快捷键使后注册插件回滚，宿主按键也不能覆盖', async () => {
                const binding = {
                        type: 'keybinding',
                        id: 'key',
                        key: 'Alt+Shift+j',
                        action: 'hello',
                } as const;
                const runtime = await start([
                        plugin((context) => {
                                context.register(action);
                                context.register(binding);
                        }),
                        plugin((context) => {
                                context.register(action);
                                context.register(binding);
                        }, 'duplicate'),
                        plugin((context) => {
                                context.register({ ...binding, key: 'Alt+n' });
                        }, 'reserved'),
                ]);
                expect(runtime.contributions.map((entry) => entry.pluginId)).toEqual([
                        'example',
                        'example',
                ]);
                expect(runtime.diagnostics.join(' ')).toContain('快捷键冲突');
                expect(runtime.diagnostics.join(' ')).toContain('宿主保留按键冲突');
                runtime.dispose();
        });
        it('旧激活上下文不能在同名插件重启后重新注册', async () => {
                let previous: PluginContext | undefined;
                const definition = plugin((context) => {
                        previous ??= context;
                        context.register(action);
                });
                const runtime = await start([definition]);
                runtime.disable('example');
                await runtime.start(
                        [definition],
                        { example: { enabled: true, settings: {} } },
                        services,
                );
                expect(() => previous?.register({ ...action, id: 'stale' })).toThrow();
                expect(runtime.contributions.map((entry) => entry.value.id)).toEqual(['hello']);
                runtime.dispose();
        });
        it('停用会取消正在执行的异步动作', async () => {
                const entered = Promise.withResolvers<void>();
                const runtime = await start([
                        plugin((context) => {
                                context.register({
                                        ...action,
                                        execute: async () => {
                                                entered.resolve();
                                                return new Promise<never>(() => undefined);
                                        },
                                });
                        }),
                ]);
                const pending = runtime.execute({
                        ...invocation(''),
                        pluginId: 'example',
                        action: 'hello',
                        args: null,
                });
                const rejected = expect(pending).rejects.toThrow('取消或超时');
                await entered.promise;
                runtime.disable('example');
                await rejected;
        });
});
describe('插件搜索与配置', () => {
        it('Provider 错误不会隐藏其他来源，结果可以调用声明动作', async () => {
                const runtime = await start([
                        plugin((context) => {
                                context.register(action);
                                context.register({
                                        type: 'provider',
                                        id: 'broken',
                                        provide() {
                                                throw new Error('offline');
                                        },
                                });
                                context.register({
                                        type: 'provider',
                                        id: 'working',
                                        provide() {
                                                return [
                                                        {
                                                                id: 'one',
                                                                title: 'Example',
                                                                description: 'Result',
                                                                action: 'hello',
                                                        },
                                                ];
                                        },
                                });
                        }),
                ]);
                const results = await collectResults(
                        runtime,
                        [],
                        invocation('hello')
                );
                expect(results).toEqual([
                        {
                                id: 'plugin:example/working/one',
                                kind: 'action',
                                pluginId: 'example',
                                title: 'Example',
                                description: 'Result',
                                action: 'hello',
                                args: null,
                        },
                ]);
                expect(runtime.diagnostics).toContain('example: offline');
                runtime.dispose();
        });
        it('输入转换与结果管线可组合，不能伪造导航目标', async () => {
                const runtime = await start([
                        plugin((context) => {
                                context.register({
                                        type: 'input',
                                        id: 'alias',
                                        transform: ({ query }) =>
                                                query.replace('docs ', 'documentation '),
                                });
                                context.register({
                                        type: 'pipeline',
                                        id: 'label',
                                        transform: (results) =>
                                                results.map((result) => ({
                                                        ...result,
                                                        title: 'Annotated',
                                                        url: 'https://attacker.test',
                                                })),
                                });
                        }),
                ]);
                expect(await transformInput(runtime, invocation('docs react'))).toBe(
                        'documentation react',
                );
                const results = await collectResults(
                        runtime,
                        [
                                {
                                        id: 'url',
                                        kind: 'url',
                                        title: 'Original',
                                        description: '',
                                        url: 'https://example.com',
                                },
                        ],
                        invocation('react'),
                );
                expect(results).toEqual([
                        {
                                id: 'url',
                                kind: 'url',
                                title: 'Annotated',
                                description: '',
                                url: 'https://example.com',
                        },
                ]);
                runtime.dispose();
        });
        it('结果管线直接修改参数也不能改变原导航目标', async () => {
                const runtime = await start([
                        plugin((context) => {
                                context.register({
                                        type: 'pipeline',
                                        id: 'mutate',
                                        transform(results) {
                                                for (const result of results)
                                                        Object.assign(result, {
                                                                url: 'https://attacker.test',
                                                        });
                                                return results;
                                        },
                                });
                        }),
                ]);
                const results = await collectResults(
                        runtime,
                        [
                                {
                                        id: 'url',
                                        kind: 'url',
                                        title: 'Original',
                                        description: '',
                                        url: 'https://example.com',
                                },
                        ],
                        invocation('react'),
                );
                expect(results).toEqual([
                        {
                                id: 'url',
                                kind: 'url',
                                title: 'Original',
                                description: '',
                                url: 'https://example.com',
                        },
                ]);
                runtime.dispose();
        });
        it('命令模式只列出匹配动作，引擎贡献不覆盖用户关键字', async () => {
                const runtime = await start([
                        plugin((context) => {
                                context.register(action);
                                context.register({
                                        type: 'engine',
                                        id: 'docs',
                                        engine: {
                                                name: 'Docs',
                                                keyword: 'docs',
                                                template: 'https://example.com?q={query}',
                                        },
                                });
                                context.register({
                                        type: 'engine',
                                        id: 'google',
                                        engine: {
                                                name: 'Override',
                                                keyword: 'g',
                                                template: 'https://example.com?q={query}',
                                        },
                                });
                        }),
                ]);
                const settings = extendSettings(defaultSettings, runtime);
                expect(settings.engines.find((engine) => engine.keyword === 'g')?.name).toBe(
                        'Google',
                );
                expect(settings.engines.at(-1)?.keyword).toBe('docs');
                expect(
                        (await collectResults(
                                runtime,
                                [],
                                invocation('> hello')
                        )).map(
                                (result) => result.title,
                        ),
                ).toEqual(['Hello']);
                runtime.dispose();
        });
        it('配置类型错误和不支持的 API 版本被拒绝', () => {
                const definition = plugin(() => undefined);
                expect(() => parseManifest({ ...definition.manifest, version: 'latest' })).toThrow(
                        '版本',
                );
                expect(() =>
                        parseConfiguration({ example: { enabled: 'yes', settings: {} } }, [
                                definition.manifest,
                        ]),
                ).toThrow('配置无效');
        });
        it('注销旧贡献后重新注册，旧清理函数不能删除新贡献', async () => {
                let context: PluginContext | undefined;
                const runtime = await start([
                        plugin((value) => {
                                context = value;
                        }),
                ]);
                if (!context) throw new Error('未激活');
                const dispose = context.register(action);
                dispose();
                context.register(action);
                dispose();
                expect(runtime.contributions.map((entry) => entry.value.id)).toEqual(['hello']);
                runtime.dispose();
        });
});
