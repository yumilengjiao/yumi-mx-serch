import { expect, it } from 'vitest';
import { PluginStorage } from './storage';

function createStorage(initial: Record<string, unknown> = {}): PluginStorage {
        const values = structuredClone(initial);
        return new PluginStorage({
                getAll: () => Promise.resolve(structuredClone(values)),
                set(key, value) {
                        values[key] = structuredClone(value);
                        return Promise.resolve();
                },
                remove(key) {
                        delete values[key];
                        return Promise.resolve();
                },
        });
}
it('存储命名空间隔离并按提交顺序读写', async () => {
        const storage = createStorage();
        await Promise.all([
                storage.set(
                        'alpha',
                        'value',
                        'first'
                ),
                storage.set(
                        'beta',
                        'value',
                        'other'
                ),
                storage.set(
                        'alpha',
                        'value',
                        'last'
                ),
        ]);
        expect(await storage.get('alpha', 'value')).toBe('last');
        expect(await storage.get('beta', 'value')).toBe('other');
        await storage.remove('alpha', 'value');
        expect(await storage.get('alpha', 'value')).toBeNull();
        expect(await storage.get('beta', 'value')).toBe('other');
});
it('并发写入不能越过键数配额，失败后仍可删除并写入', async () => {
        const storage = createStorage(
                Object.fromEntries(
                        Array.from({ length: 99 }, (_, index) => [
                                `plugin:example:key-${index}`,
                                index,
                        ]),
                ),
        );
        const results = await Promise.allSettled([
                storage.set(
                        'example',
                        'one',
                        1
                ),
                storage.set(
                        'example',
                        'two',
                        2
                ),
        ]);
        expect(results.map((item) => item.status)).toEqual(['fulfilled', 'rejected']);
        expect(await storage.get('example', 'two')).toBeNull();
        await storage.remove('example', 'one');
        await storage.set(
                'example',
                'two',
                2
        );
        expect(await storage.get('example', 'two')).toBe(2);
});
it('按 UTF-8 字节限制单项和插件总量，覆盖不会累加旧值', async () => {
        const storage = createStorage();
        await expect(storage.set(
                'example',
                'large',
                '中'.repeat(22000)
        )).rejects.toThrow('64 KiB');
        for (let index = 0; index < 16; index++)
                await storage.set(
                        'example',
                        `key-${index}`,
                        'x'.repeat(65000)
                );
        await storage.set(
                'example',
                'key-0',
                'y'.repeat(65000)
        );
        await expect(storage.set(
                'example',
                'overflow',
                'x'.repeat(65000)
        )).rejects.toThrow(
                '1 MiB',
        );
        expect(await storage.get('example', 'overflow')).toBeNull();
});
