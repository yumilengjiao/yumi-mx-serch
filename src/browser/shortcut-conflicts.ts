import { extension } from '../shared/extension-api';
import type { KeyboardShortcuts } from '../shared/shortcuts';
import type { PluginConfiguration } from '../plugins/api';
import { pluginManifests } from '../plugins/catalog';
import { normalizeKey } from '../plugins/validation';

export async function currentShortcut(): Promise<string> {
        return (
                (await extension.commands.getAll()).find(
                        (command) => command.name === 'toggle-search',
                )?.shortcut ?? ''
        );
}

function commandKey(shortcut: string): string {
        const parts = shortcut.replace('Command+', 'Meta+').replace('MacCtrl+', 'Ctrl+').split('+');
        const last = parts.pop() ?? '';
        return [...parts.toSorted(), last].join('+').toLowerCase();
}

export function checkShortcutConflicts(
        panel: KeyboardShortcuts,
        plugins: PluginConfiguration,
        global: string,
): void {
        const keys = new Set(Object.values(panel).filter(Boolean).map(commandKey));
        const toggle = commandKey(global);
        if (keys.has(toggle)) throw new Error('唤出键与面板快捷键冲突。');
        for (const manifest of pluginManifests) {
                const preferences = plugins[manifest.id];
                if (!preferences?.enabled) continue;
                for (const binding of manifest.keybindings ?? []) {
                        const override = preferences.keybindings?.[binding.id];
                        if (override === null) continue;
                        const key = normalizeKey(override ?? binding.key);
                        if (keys.has(commandKey(key)) || toggle === commandKey(key))
                                throw new Error(`快捷键 ${key} 与插件「${manifest.name}」冲突。`);
                }
        }
}
