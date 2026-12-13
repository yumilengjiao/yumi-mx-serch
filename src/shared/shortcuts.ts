export const bindings = [
        ['next', '选择下一项', 'Alt+n'],
        ['previous', '选择上一项', 'Alt+p'],
        ['down', '下一项（备用）', 'ArrowDown'],
        ['up', '上一项（备用）', 'ArrowUp'],
        ['submit', '打开当前候选', 'Enter'],
        ['newTab', '在新标签页打开', 'Alt+Enter'],
        ['complete', '补全引擎或网址', 'Tab'],
        ['engine', '确认搜索引擎', 'Space'],
        ['close', '关闭搜索面板', 'Escape'],
        ['cancel', '关闭面板（备用）', 'Ctrl+g'],
        ['help', '切换快捷键帮助', ''],
        ['options', '打开设置', ''],
        ['start', '移到行首', 'Ctrl+a'],
        ['end', '移到行尾', 'Ctrl+e'],
        ['backward', '向左移动一个字符', 'Ctrl+b'],
        ['forward', '向右移动一个字符', 'Ctrl+f'],
        ['backward-word', '向前移动一个词', 'Alt+b'],
        ['forward-word', '向后移动一个词', 'Alt+f'],
        ['delete-forward', '删除光标后的字符', 'Ctrl+d'],
        ['delete-backward', '删除光标前的字符', 'Ctrl+h'],
        ['kill-end', '剪切到行尾', 'Ctrl+k'],
        ['kill-start', '剪切到行首', 'Ctrl+u'],
        ['kill-word', '剪切下一个词', 'Alt+d'],
        ['kill-backward-word', '剪切前一个词', 'Ctrl+w'],
        ['killPrevious', '剪切前一个词（备用）', 'Alt+Backspace'],
        ['yank', '粘贴剪切内容', 'Ctrl+y'],
] as const;

export type ShortcutId = (typeof bindings)[number][0];
export type KeyboardShortcuts = Readonly<Record<ShortcutId, string>>;
const modifiers = ['Alt', 'Ctrl', 'Meta', 'Shift'];
const special =
        /^(?:Enter|Tab|Escape|Arrow(?:Up|Down|Left|Right)|Home|End|PageUp|PageDown|F(?:[1-9]|1[0-2]))$/u;

function normalize(value: string, id: ShortcutId): string {
        if (!value) return '';
        const parts = value.split('+');
        const last = parts.pop() ?? '';
        const key = last.length === 1 ? last.toLowerCase() : last;
        const printable =
                /^[a-z0-9]$/u.test(key) ||
                ",.;/[]`'=-".split('').includes(key) ||
                ['Space', 'Backspace', 'Delete'].includes(key);
        if (
                parts.some((part) => !modifiers.includes(part)) ||
                new Set(parts).size !== parts.length ||
                (parts.includes('Ctrl') && parts.includes('Alt')) ||
                (!special.test(key) &&
                        !(printable && parts.some((part) => part !== 'Shift')) &&
                        !(id === 'engine' && value === 'Space'))
        )
                throw new Error('请使用 Ctrl、Alt 或 Meta 组合键，或功能键。');
        return [...parts.toSorted(), key].join('+');
}

export function parseShortcuts(value?: unknown): KeyboardShortcuts {
        const entries = new Map<string, unknown>();
        if (value !== undefined) {
                if (!value || typeof value !== 'object' || Array.isArray(value))
                        throw new Error('快捷键设置无效。');
                for (const [name, key] of Object.entries(value)) entries.set(name, key);
        }
        const used = new Map<string, string>();
        const result: Partial<Record<ShortcutId, string>> = {};
        for (const [id, label, fallback] of bindings) {
                const key = entries.has(id) ? entries.get(id) : fallback;
                if (typeof key !== 'string') throw new Error('快捷键设置无效。');
                const normalized = normalize(key, id);
                if (used.has(normalized))
                        throw new Error(
                                `快捷键不能重复：${normalized}（${used.get(normalized)}、${label}）`,
                        );
                if (normalized) used.set(normalized, label);
                result[id] = normalized;
        }
        // The table is the source of every required shortcut id.
        return result as KeyboardShortcuts;
}
export const defaultShortcuts = parseShortcuts();

type KeyEvent = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>;
export function shortcutFromEvent(event: KeyEvent): string {
        const key = event.key === ' ' ? 'Space' : event.key;
        const modifiers = [
                event.altKey && 'Alt',
                event.ctrlKey && 'Ctrl',
                event.metaKey && 'Meta',
                event.shiftKey && 'Shift',
        ].filter((modifier): modifier is string => Boolean(modifier));
        return [...modifiers, key.length === 1 ? key.toLowerCase() : key].join('+');
}
export function matchShortcut(
        shortcuts: KeyboardShortcuts,
        event: KeyEvent,
): ShortcutId | undefined {
        const key = shortcutFromEvent(event);
        const binding = bindings.find(([id]) => key && shortcuts[id] === key);
        return binding?.[0];
}
export function recordShortcut(event: KeyboardEvent, id: ShortcutId): string | undefined {
        if (event.isComposing || ['Control', 'Alt', 'Shift', 'Meta'].includes(event.key))
                return undefined;
        return normalize(shortcutFromEvent(event), id);
}
