import { useActionState, useState, type JSX } from 'react';
import {
        defaultSettings,
        parseSettings,
        type SearchEngine,
        type Settings,
} from '../../shared/settings';
import { extension } from '../../shared/extension-api';
import { getErrorMessage, sendRequest } from '../../shared/messaging';
import { PluginSettings } from '../../plugins/PluginSettings';
import { AppearanceSettings } from '../appearance/AppearanceSettings';
import { EngineRow } from './EngineRow';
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

        function updateEngine(engine: SearchEngine) {
                setSettings((current) => ({
                        ...current,
                        engines: current.engines.map((item) =>
                                item.id === engine.id ? engine : item,
                        ),
                }));
        }
        function removeEngine(id: string) {
                setSettings((current) => {
                        const engines = current.engines.filter((engine) => engine.id !== id);
                        return {
                                ...current,
                                engines,
                                defaultEngineId:
                                        current.defaultEngineId === id
                                                ? (engines[0]?.id ?? '')
                                                : current.defaultEngineId,
                        };
                });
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
        const engineRows = settings.engines.map((engine) => (
                <EngineRow
                        key={engine.id}
                        engine={engine}
                        isDefault={settings.defaultEngineId === engine.id}
                        canDelete={settings.engines.length > 1}
                        onChange={updateEngine}
                        onDefault={() =>
                                setSettings((current) => ({
                                        ...current,
                                        defaultEngineId: engine.id,
                                }))
                        }
                        onDelete={() => removeEngine(engine.id)}
                />
        ));
        return (
                <main className="options-shell">
                        <header className="options-header">
                                <h1>设置</h1>
                                <a href="index.html">返回搜索 ↗</a>
                        </header>
                        <AppearanceSettings shortcuts={settings.shortcuts} />
                        <form action={saveAction}>
                                <fieldset disabled={isPending} className="settings-fields">
                                        <section className="settings-section">
                                                <h2>搜索引擎</h2>
                                                <p>
                                                        输入 @ 选择引擎，空格后输入搜索词，例如{' '}
                                                        <code>@gh react</code>。地址中的{' '}
                                                        <code>{'{query}'}</code> 会替换为搜索词。
                                                </p>
                                                <div className="engine-list">{engineRows}</div>
                                                <button
                                                        type="button"
                                                        className="secondary"
                                                        disabled={settings.engines.length >= 30}
                                                        onClick={() =>
                                                                setSettings((current) => ({
                                                                        ...current,
                                                                        engines: [
                                                                                ...current.engines,
                                                                                {
                                                                                        id: crypto.randomUUID(),
                                                                                        name: '',
                                                                                        keyword: '',
                                                                                        template: '',
                                                                                },
                                                                        ],
                                                                }))
                                                        }
                                                >
                                                        + 添加搜索引擎
                                                </button>
                                        </section>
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
                                                <button
                                                        type="button"
                                                        className="secondary"
                                                        onClick={() =>
                                                                setSettings((current) => ({
                                                                        ...current,
                                                                        engines: defaultSettings.engines,
                                                                        defaultEngineId:
                                                                                defaultSettings.defaultEngineId,
                                                                }))
                                                        }
                                                >
                                                        恢复默认引擎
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
