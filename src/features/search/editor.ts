export interface EditorState {
        readonly value: string;
        readonly start: number;
        readonly end: number;
        readonly killBuffer: string;
}
export type EditCommand =
        | 'start'
        | 'end'
        | 'backward'
        | 'forward'
        | 'backward-word'
        | 'forward-word'
        | 'delete-forward'
        | 'delete-backward'
        | 'kill-end'
        | 'kill-start'
        | 'kill-word'
        | 'kill-backward-word'
        | 'yank';

function previousCharacter(value: string, position: number): number {
        const segments = [
                ...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
                        value.slice(0, position),
                ),
        ];
        return segments.at(-1)?.index ?? 0;
}
function nextCharacter(value: string, position: number): number {
        const segment = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
                .segment(value.slice(position))
                [Symbol.iterator]()
                .next();
        return position + (segment.done ? 0 : segment.value.segment.length);
}
function previousWord(value: string, position: number): number {
        return value
                .slice(0, position)
                .replace(/[\p{L}\p{N}_]+[^\p{L}\p{N}_]*$|[^\p{L}\p{N}_]+$/u, '').length;
}
function nextWord(value: string, position: number): number {
        return (
                position +
                (/^[^\p{L}\p{N}_]*[\p{L}\p{N}_]+|^[^\p{L}\p{N}_]+/u.exec(value.slice(position))?.[0]
                        .length ?? 0)
        );
}

export function editText(state: EditorState, command: EditCommand): EditorState {
        const { value, start, end, killBuffer } = state;
        const move = (position: number): EditorState => ({
                ...state,
                start: position,
                end: position,
        });
        const remove = (
                from: number,
                to: number,
                isKill = false
        ): EditorState => ({
                value: value.slice(0, from) + value.slice(to),
                start: from,
                end: from,
                killBuffer: isKill && from !== to ? value.slice(from, to) : killBuffer,
        });
        switch (command) {
                case 'start':
                        return move(0);
                case 'end':
                        return move(value.length);
                case 'backward':
                        return move(start !== end ? start : previousCharacter(value, start));
                case 'forward':
                        return move(start !== end ? end : nextCharacter(value, end));
                case 'backward-word':
                        return move(previousWord(value, start));
                case 'forward-word':
                        return move(nextWord(value, end));
                case 'delete-forward':
                        return remove(start, start !== end ? end : nextCharacter(value, end));
                case 'delete-backward':
                        return remove(start !== end ? start : previousCharacter(value, start), end);
                case 'kill-end':
                        return remove(
                                start,
                                value.length,
                                true
                        );
                case 'kill-start':
                        return remove(
                                0,
                                end,
                                true
                        );
                case 'kill-word':
                        return remove(
                                start,
                                nextWord(value, end),
                                true
                        );
                case 'kill-backward-word':
                        return remove(
                                start !== end ? start : previousWord(value, start),
                                end,
                                true,
                        );
                case 'yank':
                        return {
                                value: value.slice(0, start) + killBuffer + value.slice(end),
                                start: start + killBuffer.length,
                                end: start + killBuffer.length,
                                killBuffer,
                        };
                default: {
                        const exhaustive: never = command;
                        return exhaustive;
                }
        }
}

const controlCommands: Readonly<Record<string, EditCommand>> = {
        a: 'start',
        e: 'end',
        b: 'backward',
        f: 'forward',
        d: 'delete-forward',
        h: 'delete-backward',
        k: 'kill-end',
        u: 'kill-start',
        w: 'kill-backward-word',
        y: 'yank',
};
const metaCommands: Readonly<Record<string, EditCommand>> = {
        b: 'backward-word',
        f: 'forward-word',
        d: 'kill-word',
        Backspace: 'kill-backward-word',
};

export function getEditCommand(event: {
        readonly key: string;
        readonly ctrlKey: boolean;
        readonly altKey: boolean;
        readonly metaKey: boolean;
        readonly shiftKey: boolean;
}): EditCommand | undefined {
        if (event.metaKey || event.shiftKey || (event.ctrlKey && event.altKey)) return undefined;
        if (event.ctrlKey) return controlCommands[event.key];
        if (event.altKey) return metaCommands[event.key];
        return undefined;
}
