import { describe, expect, it } from 'vitest';
import { editText, type EditorState } from './editor';
import { matchShortcut, defaultShortcuts } from '../../shared/shortcuts';

function editor(
        value: string,
        start: number,
        end = start
): EditorState {
        return { value, start, end, killBuffer: '' };
}

describe('Emacs 编辑', () => {
        it('C-k 剪切到末尾后 C-y 在光标处恢复', () => {
                const killed = editText(editor('hello world', 6), 'kill-end');
                expect(killed).toEqual({ value: 'hello ', start: 6, end: 6, killBuffer: 'world' });
                expect(editText(killed, 'yank')).toEqual({
                        value: 'hello world',
                        start: 11,
                        end: 11,
                        killBuffer: 'world',
                });
        });
        it('C-w 删除前一个单词及尾部空白', () => {
                expect(editText(editor('hello world  ', 13), 'kill-backward-word')).toEqual({
                        value: 'hello ',
                        start: 6,
                        end: 6,
                        killBuffer: 'world  ',
                });
        });
        it('删除完整 emoji 字素而不留下半个字符', () => {
                expect(editText(editor('a👨‍👩‍👧b', 9), 'delete-backward').value).toBe('ab');
        });
        it('C-d 删除选区', () => {
                expect(editText(editor(
                        'hello world',
                        0,
                        5
                ), 'delete-forward').value).toBe(
                        ' world',
                );
        });
        it('空行剪切不会覆盖已有的剪切缓冲', () => {
                expect(
                        editText({ ...editor('', 0), killBuffer: 'saved' }, 'kill-end').killBuffer,
                ).toBe('saved');
        });
        it('AltGr 组合不触发编辑命令', () => {
                expect(
                        matchShortcut(defaultShortcuts, {
                                key: 'a',
                                ctrlKey: true,
                                altKey: true,
                                metaKey: false,
                                shiftKey: false,
                        }),
                ).toBeUndefined();
        });
        it('M-b 越过标点和空白回到前一个词首', () => {
                expect(editText(editor('hello, world ', 13), 'backward-word').start).toBe(7);
        });
});
