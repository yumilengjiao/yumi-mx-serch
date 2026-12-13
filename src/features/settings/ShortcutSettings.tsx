import { useState, type JSX, type KeyboardEvent } from 'react';
import {
        bindings,
        defaultShortcuts,
        recordShortcut,
        type KeyboardShortcuts,
        type ShortcutId,
} from '../../shared/shortcuts';
import { getErrorMessage } from '../../shared/errors';
import { GlobalShortcut } from './GlobalShortcut';

export function ShortcutSettings({
        shortcuts,
        onChange,
}: {
        readonly shortcuts: KeyboardShortcuts;
        readonly onChange: (next: KeyboardShortcuts) => void;
}): JSX.Element {
        const [recording, setRecording] = useState<ShortcutId>();
        const [error, setError] = useState('');
        function capture(event: KeyboardEvent<HTMLButtonElement>) {
                if (!recording) return;
                event.preventDefault();
                event.stopPropagation();
                try {
                        const shortcut = recordShortcut(event.nativeEvent, recording);
                        if (shortcut === undefined) return;
                        onChange({ ...shortcuts, [recording]: shortcut });
                        setRecording(undefined);
                        setError('');
                } catch (caught) {
                        setError(getErrorMessage(caught));
                }
        }
        return (
                <section className="settings-section shortcut-settings">
                        <h2>键盘快捷键</h2>
                        <GlobalShortcut shortcuts={shortcuts} />
                        <p>
                                点击按键后按下新组合，点击其他位置取消录制。修改后点击“保存设置”。浏览器和系统保留的组合键可能无法使用。
                        </p>
                        <div className="shortcut-grid">
                                {bindings.map(([id, label]) => (
                                        <div className="shortcut-row" key={id}>
                                                <span>{label}</span>
                                                <button
                                                        type="button"
                                                        className="secondary"
                                                        aria-label={`快捷键 ${label}`}
                                                        aria-pressed={recording === id}
                                                        onClick={() => {
                                                                setRecording(id);
                                                                setError('');
                                                        }}
                                                        onBlur={() => setRecording(undefined)}
                                                        onKeyDown={capture}
                                                >
                                                        {recording === id
                                                                ? '按下快捷键…'
                                                                : shortcuts[id] || '未绑定'}
                                                </button>
                                                <button
                                                        type="button"
                                                        aria-label={`清除 ${label}`}
                                                        onClick={() =>
                                                                onChange({ ...shortcuts, [id]: '' })
                                                        }
                                                >
                                                        ×
                                                </button>
                                                {recording === id && error && (
                                                        <small role="alert">{error}</small>
                                                )}
                                        </div>
                                ))}
                        </div>
                        <button
                                type="button"
                                className="secondary"
                                onClick={() => onChange(defaultShortcuts)}
                        >
                                恢复默认快捷键
                        </button>
                </section>
        );
}
