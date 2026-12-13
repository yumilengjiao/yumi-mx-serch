import { useEffect, useState, type JSX } from 'react';
import { extension } from '../../shared/extension-api';
import type { KeyboardShortcuts } from '../../shared/shortcuts';
import { checkShortcutConflicts, currentShortcut } from '../../browser/shortcut-conflicts';
import { sendRequest } from '../../shared/messaging';
import { parseSnapshot } from '../../plugins/configuration';
import { pluginManifests } from '../../plugins/catalog';
import { getErrorMessage } from '../../shared/errors';

const commands: typeof chrome.commands & {
        update?: (command: { name: string; shortcut: string }) => Promise<void>;
        reset?: (name: string) => Promise<void>;
} = extension.commands;
const name = 'toggle-search';

export function GlobalShortcut({
        shortcuts,
}: {
        readonly shortcuts: KeyboardShortcuts;
}): JSX.Element {
        const [current, setCurrent] = useState('');
        const [draft, setDraft] = useState<string>();
        const [message, setMessage] = useState('');
        useEffect(() => {
                let active = true;
                function refresh() {
                        void currentShortcut()
                                .then((key) => {
                                        if (active) setCurrent(key);
                                })
                                .catch((error: unknown) => {
                                        if (active) setMessage(getErrorMessage(error));
                                });
                }
                refresh();
                window.addEventListener('focus', refresh);
                return () => {
                        active = false;
                        window.removeEventListener('focus', refresh);
                };
        }, []);
        async function change(reset = false) {
                try {
                        if (!commands.update) {
                                await extension.tabs.create({
                                        url: 'chrome://extensions/shortcuts',
                                });
                                return;
                        }
                        const shortcut = reset ? 'Alt+X' : (draft ?? current).trim();
                        const { configuration } = parseSnapshot(
                                await sendRequest({ type: 'plugins:get' }),
                                pluginManifests,
                        );
                        checkShortcutConflicts(
                                shortcuts,
                                configuration,
                                shortcut
                        );
                        if (reset && commands.reset) await commands.reset(name);
                        else await commands.update({ name, shortcut });
                        setCurrent(await currentShortcut());
                        setDraft(undefined);
                        setMessage('已更新唤出键。');
                } catch (error) {
                        setMessage(getErrorMessage(error));
                }
        }
        return (
                <div className="permission-row">
                        <label className="toggle-row">
                                唤出搜索面板
                                {commands.update ? (
                                        <input
                                                type="text"
                                                spellCheck={false}
                                                onKeyDown={(event) => {
                                                        if (event.key === 'Enter') {
                                                                event.preventDefault();
                                                                void change();
                                                        }
                                                }}
                                                placeholder="Alt+X"
                                                value={draft ?? current}
                                                onChange={(event) => {
                                                        setDraft(event.target.value);
                                                        setMessage('');
                                                }}
                                        />
                                ) : (
                                        <kbd>{current || '未绑定'}</kbd>
                                )}
                        </label>
                        <button
                                type="button"
                                className="secondary"
                                onClick={() => {
                                        void change();
                                }}
                        >
                                {commands.update ? '应用唤出键' : '在浏览器中修改'}
                        </button>
                        {commands.reset && (
                                <button
                                        type="button"
                                        className="secondary"
                                        onClick={() => {
                                                void change(true);
                                        }}
                                >
                                        恢复唤出键
                                </button>
                        )}
                        {message && <span role="status">{message}</span>}
                </div>
        );
}
