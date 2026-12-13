import { describe, expect, it } from 'vitest';
import { developerTools } from './bundled/developer-tools';
import { createPluginTestHost } from './testing';
import { parsePreferences } from './validation';

describe('插件快捷键配置', () => {
        it('覆盖默认组合键且保留动作', async () => {
                const host = await createPluginTestHost({
                        plugins: [developerTools],
                        configuration: {
                                'developer-tools': {
                                        enabled: true,
                                        settings: {},
                                        keybindings: { uuid: 'Shift+Alt+j' },
                                },
                        },
                });
                try {
                        expect(
                                host.runtime.contributions
                                        .filter((entry) => entry.value.type === 'keybinding')
                                        .map((entry) => entry.value),
                        ).toEqual([
                                {
                                        type: 'keybinding',
                                        id: 'uuid',
                                        key: 'Shift+Alt+j',
                                        action: 'uuid',
                                },
                        ]);
                        await expect(
                                host.execute('developer-tools', 'uuid'),
                        ).resolves.toHaveProperty('query');
                } finally {
                        host.dispose();
                }
        });
        it('禁用快捷键仍可执行命令', async () => {
                const host = await createPluginTestHost({
                        plugins: [developerTools],
                        configuration: {
                                'developer-tools': {
                                        enabled: true,
                                        settings: {},
                                        keybindings: { uuid: null },
                                },
                        },
                });
                try {
                        expect(
                                host.runtime.contributions.filter(
                                        (entry) => entry.value.type === 'keybinding',
                                ),
                        ).toEqual([]);
                        await expect(
                                host.execute('developer-tools', 'uuid'),
                        ).resolves.toHaveProperty('query');
                } finally {
                        host.dispose();
                }
        });
        it('保存时拒绝宿主按键和无效语法', () => {
                for (const key of ['Alt+n', 'Ctrl+a', 'Alt+Alt+j', 'j']) {
                        expect(() =>
                                parsePreferences(
                                        { enabled: true, settings: {}, keybindings: { uuid: key } },
                                        developerTools.manifest,
                                ),
                        ).toThrow();
                }
        });
        it('用户覆盖发生跨插件冲突时回滚后激活插件', async () => {
                const host = await createPluginTestHost({
                        plugins: [
                                developerTools,
                                {
                                        ...developerTools,
                                        manifest: { ...developerTools.manifest, id: 'second' },
                                },
                        ],
                        configuration: {
                                'developer-tools': {
                                        enabled: true,
                                        settings: {},
                                        keybindings: { uuid: 'Alt+Shift+j' },
                                },
                                second: {
                                        enabled: true,
                                        settings: {},
                                        keybindings: { uuid: 'Shift+Alt+j' },
                                },
                        },
                });
                try {
                        expect(host.runtime.statuses).toContainEqual({
                                id: 'second',
                                state: 'failed',
                                message: '快捷键冲突 Shift+Alt+j',
                        });
                        expect(
                                host.runtime.contributions.some(
                                        (entry) => entry.pluginId === 'second',
                                ),
                        ).toBe(false);
                        await expect(
                                host.execute('developer-tools', 'uuid'),
                        ).resolves.toHaveProperty('query');
                } finally {
                        host.dispose();
                }
        });
});
