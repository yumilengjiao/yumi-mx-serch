import { expect, it } from 'vitest';
import { defaultSettings, parseSettings } from './settings';
import { defaultShortcuts, matchShortcut, parseShortcuts } from './shortcuts';

it('旧设置补齐默认快捷键，保留方向键和备用操作', () => {
        const keys = parseSettings({ ...defaultSettings, shortcuts: undefined }).shortcuts;
        expect(keys).toEqual(defaultShortcuts);
        expect(keys).toMatchObject({
                down: 'ArrowDown',
                up: 'ArrowUp',
                cancel: 'Ctrl+g',
                killPrevious: 'Alt+Backspace',
        });
});
it('保留普通字符输入，禁止重复和 AltGr 组合', () => {
        for (const next of ['a', 'Shift+j', 'Ctrl+Alt+j', 'Alt+P', 'Ctrl+Ctrl+a', null])
                expect(() => parseShortcuts({ next })).toThrow();
});
it('清除后不触发原快捷键，组合键大小写和修饰键顺序一致', () => {
        const keys = parseShortcuts({ next: '', help: 'Shift+Alt+J' });
        const event = { ctrlKey: false, metaKey: false, altKey: true, shiftKey: false, key: 'n' };
        expect(matchShortcut(keys, event)).toBeUndefined();
        expect(matchShortcut(keys, { ...event, key: 'J', shiftKey: true })).toBe('help');
});
