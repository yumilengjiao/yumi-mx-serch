import { expect, it } from 'vitest';
import { createPluginTestHost } from './testing';
import { definePlugin } from './api';
import { collectResults } from './search';

it('连续故障暂停对应 Provider，保留同插件其他贡献与核心结果', async () => {
        let calls = 0;
        const host = await createPluginTestHost({
                plugins: [
                        definePlugin({
                                manifest: {
                                        id: 'example',
                                        name: 'Example',
                                        description: '',
                                        version: '1.0.0',
                                        apiVersion: 1,
                                        capabilities: [],
                                },
                                activate(context) {
                                        context.register({
                                                type: 'provider',
                                                id: 'broken',
                                                provide() {
                                                        calls++;
                                                        throw new Error('offline');
                                                },
                                        });
                                        context.register({
                                                type: 'action',
                                                id: 'healthy',
                                                title: 'Healthy',
                                                description: '',
                                                execute() {
                                                        return { message: 'ok' };
                                                },
                                        });
                                },
                        }),
                ],
        });
        const base = [
                {
                        id: 'core',
                        kind: 'url',
                        title: 'Core',
                        description: '',
                        url: 'https://example.com',
                },
        ] as const;
        try {
                for (let index = 0; index < 4; index++) {
                        expect(
                                await collectResults(
                                        host.runtime,
                                        base,
                                        {
                                        query: 'query',
                                        signal: new AbortController().signal,
                                }
                                ),
                        ).toEqual(base);
                }
                expect(calls).toBe(3);
                expect(host.runtime.diagnostics.join(' ')).toContain('已暂停');
                await expect(host.execute('example', 'healthy')).resolves.toEqual({
                        message: 'ok',
                });
        } finally {
                host.dispose();
        }
});

it('查询取消不会记录故障或暂停 Provider', async () => {
        const host = await createPluginTestHost({
                plugins: [
                        definePlugin({
                                manifest: {
                                        id: 'example',
                                        name: 'Example',
                                        description: '',
                                        version: '1.0.0',
                                        apiVersion: 1,
                                        capabilities: [],
                                },
                                activate(context) {
                                        context.register({
                                                type: 'provider',
                                                id: 'waiting',
                                                provide: () => new Promise<never>(() => undefined),
                                        });
                                },
                        }),
                ],
        });
        try {
                for (let index = 0; index < 4; index++) {
                        const controller = new AbortController();
                        const task = collectResults(
                                host.runtime,
                                [],
                                {
                                query: 'query',
                                signal: controller.signal,
                        }
                        );
                        const rejected = expect(task).rejects.toThrow();
                        controller.abort();
                        await rejected;
                }
                expect(host.runtime.diagnostics).toEqual([]);
                expect(host.runtime.contributions).toHaveLength(1);
        } finally {
                host.dispose();
        }
});
