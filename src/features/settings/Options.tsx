import { useActionState, useState, type JSX } from 'react';
import { parseSettings, type Settings } from '../../shared/settings';
import { extension } from '../../shared/extension-api';
import { getErrorMessage, sendRequest } from '../../shared/messaging';
import { PluginSettings } from '../../plugins/PluginSettings';
import { AppearanceSettings } from '../appearance/AppearanceSettings';
import { EngineSettings, type EngineConfiguration } from './EngineSettings';
import { ShortcutSettings } from './ShortcutSettings';

interface OptionsProps {
        readonly initialSettings: Settings;
        readonly initialPermissions: { readonly bookmarks: boolean; readonly history: boolean };
}
export function Options({ initialSettings, initialPermissions }: OptionsProps): JSX.Element {
        const [settings, setSettings] = useState(initialSettings);
        const [permissions, setPermissions] = useState(initialPermissions);
        const [permissionMessage, setPermissionMessage] = useState('');
        const [status, saveAction, isPending] = useActionState(
                async (_previous: string, data: FormData) => {
                        try {
                                const next = parseSettings({
                                        ...settings,
                                        urlInNewTab: data.has('urlInNewTab'),
                                        openInNewTab: data.has('openInNewTab'),
                                        sources: {
                                                tabs: data.has('tabs'),
                                                bookmarks: data.has('bookmarks'),
                                                history: data.has('history'),
                                        },
                                });
                                await sendRequest({ type: 'settings:save', settings: next });
                                setSettings(next);
                                return '设置已保存。';
                        } catch (error) {
                                return getErrorMessage(error);
                        }
                },
                '',
        );

        async function saveEngines(configuration: EngineConfiguration) {
                const saved = parseSettings(await sendRequest({ type: 'settings:get' }));
                const next = parseSettings({ ...saved, ...configuration });
                await sendRequest({ type: 'settings:save', settings: next });
                setSettings((current) => ({
                        ...current,
                        engines: next.engines,
                        defaultEngineId: next.defaultEngineId,
                }));
        }
        async function changePermission(source: 'bookmarks' | 'history') {
                try {
                        // Keep the request before any await so the browser retains the user gesture.
                        const result = permissions[source]
                                ? await extension.permissions.remove({ permissions: [source] })
                                : await extension.permissions.request({ permissions: [source] });
                        if (!result) {
                                setPermissionMessage('权限未变更，你可以稍后重试。');
                                return;
                        }
                        setPermissions((current) => ({ ...current, [source]: !current[source] }));
                        setPermissionMessage('权限已更新。');
                } catch (error) {
                        setPermissionMessage(getErrorMessage(error));
                }
        }
        return (
                <main className="options-shell">
                        <header className="options-header">
                                <h1>设置</h1>
                                <a href="index.html">返回搜索 ↗</a>
                        </header>
                        <AppearanceSettings shortcuts={settings.shortcuts} />
                        <EngineSettings
                                configuration={{
                                        engines: settings.engines,
                                        defaultEngineId: settings.defaultEngineId,
                                }}
                                onSave={saveEngines}
                                disabled={isPending}
                        />
                        <form action={saveAction}>
                                <fieldset disabled={isPending} className="settings-fields">
                                        <section className="settings-section">
                                                <h2>搜索来源</h2>
                                                <p>
                                                        浏览记录只用于本地候选结果。书签和历史记录需要单独授权；未授权时仍可搜索网页和标签页。
                                                </p>
                                                <label className="toggle-row">
                                                        <span>
                                                                打开的标签页{' '}
                                                                <small>使用 % 只搜索标签页</small>
                                                        </span>
                                                        <input
                                                                type="checkbox"
                                                                name="tabs"
                                                                defaultChecked={
                                                                        settings.sources.tabs
                                                                }
                                                        />
                                                </label>
                                                <div className="permission-row">
                                                        <label className="toggle-row">
                                                                <span>
                                                                        书签{' '}
                                                                        <small>
                                                                                使用 * 只搜索书签
                                                                        </small>
                                                                </span>
                                                                <input
                                                                        type="checkbox"
                                                                        name="bookmarks"
                                                                        defaultChecked={
                                                                                settings.sources
                                                                                        .bookmarks
                                                                        }
                                                                />
                                                        </label>
                                                        <button
                                                                type="button"
                                                                className="secondary"
                                                                onClick={() => {
                                                                        void changePermission(
                                                                                'bookmarks',
                                                                        );
                                                                }}
                                                        >
                                                                {permissions.bookmarks
                                                                        ? '撤销书签权限'
                                                                        : '授权书签'}
                                                        </button>
                                                </div>
                                                <div className="permission-row">
                                                        <label className="toggle-row">
                                                                <span>
                                                                        历史记录{' '}
                                                                        <small>
                                                                                使用 # 只搜索历史
                                                                        </small>
                                                                </span>
                                                                <input
                                                                        type="checkbox"
                                                                        name="history"
                                                                        defaultChecked={
                                                                                settings.sources
                                                                                        .history
                                                                        }
                                                                />
                                                        </label>
                                                        <button
                                                                type="button"
                                                                className="secondary"
                                                                onClick={() => {
                                                                        void changePermission(
                                                                                'history',
                                                                        );
                                                                }}
                                                        >
                                                                {permissions.history
                                                                        ? '撤销历史权限'
                                                                        : '授权历史记录'}
                                                        </button>
                                                </div>
                                                <p role="status">{permissionMessage}</p>
                                        </section>
                                        <section className="settings-section">
                                                <h2>打开方式</h2>
                                                <label className="toggle-row">
                                                        网络搜索结果
                                                        <select
                                                                value={
                                                                        settings.searchInNewTab
                                                                                ? 'new'
                                                                                : 'current'
                                                                }
                                                                onChange={(event) =>
                                                                        setSettings({
                                                                                ...settings,
                                                                                searchInNewTab:
                                                                                        event.target
                                                                                                .value ===
                                                                                        'new',
                                                                        })
                                                                }
                                                        >
                                                                <option value="new">
                                                                        新标签页
                                                                </option>
                                                                <option value="current">
                                                                        当前标签页
                                                                </option>
                                                        </select>
                                                </label>
                                                <label className="toggle-row">
                                                        直接访问网址时默认在新标签页打开
                                                        <input
                                                                type="checkbox"
                                                                name="urlInNewTab"
                                                                defaultChecked={
                                                                        settings.urlInNewTab
                                                                }
                                                        />
                                                </label>
                                                <label className="toggle-row">
                                                        <span>
                                                                书签和历史记录默认在新标签页打开{' '}
                                                                <small>
                                                                        {settings.shortcuts
                                                                                .newTab &&
                                                                                `可用 ${settings.shortcuts.newTab} 临时在新标签页打开`}
                                                                </small>
                                                        </span>
                                                        <input
                                                                type="checkbox"
                                                                name="openInNewTab"
                                                                defaultChecked={
                                                                        settings.openInNewTab
                                                                }
                                                        />
                                                </label>
                                        </section>
                                        <ShortcutSettings
                                                shortcuts={settings.shortcuts}
                                                onChange={(shortcuts) =>
                                                        setSettings((current) => ({
                                                                ...current,
                                                                shortcuts,
                                                        }))
                                                }
                                        />
                                        <div className="settings-actions">
                                                <button type="submit" className="primary">
                                                        {isPending ? '正在保存…' : '保存设置'}
                                                </button>
                                                <span role="status">{status}</span>
                                        </div>
                                </fieldset>
                        </form>
                        <PluginSettings />
                        <footer className="options-footer">Yumi M-x Search · 为键盘而生</footer>
                </main>
        );
}
