import { expect, it } from 'vitest';
import { createPluginTestHost } from './testing';
import { developerTools } from './bundled/developer-tools';

it('开发者可在无浏览器环境验证真实插件并释放资源', async () => {
        const host = await createPluginTestHost({ plugins: [developerTools] });
        try {
                expect(host.runtime.statuses).toEqual([
                        { id: 'developer-tools', state: 'active', message: '' },
                ]);
                const result = await host.execute('developer-tools', 'uuid');
                expect(result?.query).toMatch(
                        /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u,
                );
                expect(result?.message).toBe(`UUID：${result?.query}`);
        } finally {
                host.dispose();
        }
        expect(host.runtime.contributions).toEqual([]);
});
