import { describe, expect, it } from 'vitest';
import {
        definePlugin,
        type PluginContext,
        type PluginDefinition,
        type PluginServices,
} from './api';
import { PluginRuntime } from './runtime';
import { planActivation } from './dependencies';

function definition(
        id: string,
        dependencies: Readonly<Record<string, string>> = {},
): PluginDefinition {
        return definePlugin({
                manifest: {
                        id,
                        name: id,
                        description: '',
                        version: '1.2.0',
                        apiVersion: 1,
                        capabilities: [],
                        dependencies,
                },
                activate() {},
        });
}
function unavailable(): PluginServices {
        throw new Error('测试未提供服务');
}

describe('插件依赖图', () => {
        it('以稳定顺序先激活依赖，精确比较版本数字', () => {
                const consumer = definition('consumer', { base: '1.1.9' });
                const plan = planActivation([
                        consumer,
                        definition('independent'),
                        definition('base'),
                ]);
                expect(plan.ordered.map((item) => item.manifest.id)).toEqual([
                        'base',
                        'consumer',
                        'independent',
                ]);
                expect(plan.errors.size).toBe(0);
                expect(
                        planActivation([
                                definition('consumer', { base: '1.10.0' }),
                                definition('base'),
                        ]).errors.get('consumer'),
                ).toContain('>= 1.10.0');
        });
        it('循环、缺失和重复依赖不影响无关插件', () => {
                const plan = planActivation([
                        definition('alpha', { beta: '1.0.0' }),
                        definition('beta', { alpha: '1.0.0' }),
                        definition('missing', { absent: '1.0.0' }),
                        definition('duplicate'),
                        definition('duplicate'),
                        definition('healthy'),
                ]);
                expect(plan.ordered.map((item) => item.manifest.id)).toEqual(['healthy']);
                expect([...plan.errors.keys()].toSorted()).toEqual([
                        'alpha',
                        'beta',
                        'duplicate',
                        'missing',
                ]);
        });
        it('停用依赖先释放消费者，停用顺序与激活相反', async () => {
                const order: string[] = [];
                const base = definition('base');
                const consumer = definition('consumer', { base: '1.0.0' });
                const runtime = new PluginRuntime();
                const definitions = [consumer, base].map((item) => ({
                        ...item,
                        activate(context: PluginContext) {
                                order.push(item.manifest.id);
                                context.onDispose(() => {
                                        order.push(`dispose:${item.manifest.id}`);
                                });
                        },
                }));
                // These plugins need no host services; the factory must still return the API shape.
                await runtime.start(
                        definitions,
                        {
                                base: { enabled: true, settings: {} },
                                consumer: { enabled: true, settings: {} },
                        },
                        () => services(),
                );
                runtime.disable('base');
                expect(order).toEqual(['base', 'consumer', 'dispose:consumer', 'dispose:base']);
                expect(runtime.statuses.find((item) => item.id === 'consumer')?.state).toBe(
                        'blocked',
                );
                expect(runtime.contributions).toEqual([]);
        });
        it('禁用的依赖不被自动启用，消费者获得阻塞原因', async () => {
                const runtime = new PluginRuntime();
                await runtime.start(
                        [definition('consumer', { base: '1.0.0' }), definition('base')],
                        { consumer: { enabled: true, settings: {} } },
                        unavailable,
                );
                expect(runtime.statuses).toContainEqual({
                        id: 'consumer',
                        state: 'blocked',
                        message: '依赖 base 未启用或激活失败',
                });
        });
        it('动作组合传递查询与取消信号', async () => {
                const host = await import('./testing').then(({ createPluginTestHost }) =>
                        createPluginTestHost({
                                plugins: [
                                        {
                                                ...definition('example'),
                                                activate(context) {
                                                        context.register({
                                                                type: 'action',
                                                                id: 'inner',
                                                                title: 'Inner',
                                                                description: '',
                                                                execute(_args, invocation) {
                                                                        return {
                                                                                message: invocation.query,
                                                                        };
                                                                },
                                                        });
                                                        context.register({
                                                                type: 'action',
                                                                id: 'outer',
                                                                title: 'Outer',
                                                                description: '',
                                                                execute(args, invocation) {
                                                                        return context.execute(
                                                                                'inner',
                                                                                args,
                                                                                invocation,
                                                                        );
                                                                },
                                                        });
                                                },
                                        },
                                ],
                        }),
                );
                try {
                        await expect(
                                host.runtime.execute({
                                        pluginId: 'example',
                                        action: 'outer',
                                        args: null,
                                        query: 'context retained',
                                        signal: new AbortController().signal,
                                }),
                        ).resolves.toEqual({ message: 'context retained' });
                } finally {
                        host.dispose();
                }
        });
        it('动作参数验证失败不会执行副作用', async () => {
                let executed = false;
                const item = {
                        ...definition('example'),
                        activate(context: PluginContext) {
                                context.register({
                                        type: 'action',
                                        id: 'validated',
                                        title: 'Validated',
                                        description: '',
                                        validateArgs() {
                                                throw new Error('需要字符串');
                                        },
                                        execute() {
                                                executed = true;
                                        },
                                });
                        },
                };
                const runtime = new PluginRuntime();
                await runtime.start(
                        [item],
                        { example: { enabled: true, settings: {} } },
                        services
                );
                await expect(
                        runtime.execute({
                                pluginId: 'example',
                                action: 'validated',
                                args: 1,
                                query: '',
                                signal: new AbortController().signal,
                        }),
                ).rejects.toThrow('需要字符串');
                expect(executed).toBe(false);
                runtime.dispose();
        });
});
function services(): PluginServices {
        const reject = (): Promise<never> => Promise.reject(new Error('未提供服务'));
        return {
                storage: { get: reject, set: reject, remove: reject },
                browser: { search: reject, open: reject },
                readSettings: reject,
                openOptions: reject,
                fetchText: reject,
        };
}
