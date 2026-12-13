import { useEffect, useState, type JSX } from 'react';
import { pluginManifests } from './catalog';
import { parsePreferences } from './validation';
import { parseSnapshot } from './configuration';
import { sendRequest } from '../shared/messaging';
import { getErrorMessage } from '../shared/errors';
import type { PluginConfiguration, PluginManifest, PluginPreferences } from './api';

function PluginCard({
        manifest,
        initial,
}: {
        readonly manifest: PluginManifest;
        readonly initial: PluginPreferences;
}): JSX.Element {
        const [preferences, setPreferences] = useState(initial);
        const [message, setMessage] = useState('');
        const [isSaving, setIsSaving] = useState(false);
        async function save() {
                setIsSaving(true);
                try {
                        await sendRequest({
                                type: 'plugins:save',
                                pluginId: manifest.id,
                                preferences: {
                                        enabled: preferences.enabled,
                                        settings: preferences.settings,
                                        ...(preferences.keybindings
                                                ? { keybindings: preferences.keybindings }
                                                : {}),
                                },
                        });
                        setMessage('插件配置已保存，已打开的面板会自动更新。');
                } catch (error) {
                        setMessage(getErrorMessage(error));
                } finally {
                        setIsSaving(false);
                }
        }
        return (
                <fieldset disabled={isSaving} className="settings-section">
                        <legend>{manifest.name}</legend>
                        <p>{manifest.description}</p>
                        <p>
                                版本 {manifest.version} · API {manifest.apiVersion} · 能力：
                                {manifest.capabilities.join('、') || '无'}
                        </p>
                        {manifest.dependencies && (
                                <p>
                                        依赖：
                                        {Object.entries(manifest.dependencies)
                                                .map(([id, minimum]) => `${id} ≥ ${minimum}`)
                                                .join('、')}
                                </p>
                        )}
                        <label className="toggle-row">
                                启用 {manifest.name}
                                <input
                                        type="checkbox"
                                        checked={preferences.enabled}
                                        onChange={(event) =>
                                                setPreferences({
                                                        ...preferences,
                                                        enabled: event.target.checked,
                                                })
                                        }
                                />
                        </label>
                        {manifest.settings?.map((field) => (
                                <label className="toggle-row" key={field.id}>
                                        {field.label}
                                        <input
                                                type={
                                                        field.type === 'boolean'
                                                                ? 'checkbox'
                                                                : field.type === 'number'
                                                                  ? 'number'
                                                                  : 'text'
                                                }
                                                {...(field.type === 'boolean'
                                                        ? {
                                                                  checked: Boolean(
                                                                          preferences.settings[
                                                                                  field.id
                                                                          ],
                                                                  ),
                                                          }
                                                        : {
                                                                  value: String(
                                                                          preferences.settings[
                                                                                  field.id
                                                                          ] ?? '',
                                                                  ),
                                                          })}
                                                onChange={(event) =>
                                                        setPreferences({
                                                                ...preferences,
                                                                settings: {
                                                                        ...preferences.settings,
                                                                        [field.id]:
                                                                                field.type ===
                                                                                'boolean'
                                                                                        ? event
                                                                                                  .target
                                                                                                  .checked
                                                                                        : field.type ===
                                                                                            'number'
                                                                                          ? Number(
                                                                                                    event
                                                                                                            .target
                                                                                                            .value,
                                                                                            )
                                                                                          : event
                                                                                                    .target
                                                                                                    .value,
                                                                },
                                                        })
                                                }
                                        />
                                </label>
                        ))}
                        {manifest.keybindings?.map((binding) => (
                                <label className="toggle-row" key={binding.id}>
                                        快捷键 {binding.id}（留空禁用）
                                        <input
                                                type="text"
                                                value={
                                                        preferences.keybindings?.[binding.id] ===
                                                        null
                                                                ? ''
                                                                : (preferences.keybindings?.[
                                                                          binding.id
                                                                  ] ?? binding.key)
                                                }
                                                onChange={(event) =>
                                                        setPreferences({
                                                                ...preferences,
                                                                keybindings: {
                                                                        ...preferences.keybindings,
                                                                        [binding.id]:
                                                                                event.target
                                                                                        .value ||
                                                                                null,
                                                                },
                                                        })
                                                }
                                        />
                                </label>
                        ))}
                        <button
                                type="button"
                                className="secondary"
                                onClick={() => {
                                        void save();
                                }}
                        >
                                保存 {manifest.name}
                        </button>
                        <button
                                type="button"
                                className="secondary"
                                onClick={() => {
                                        setPreferences(
                                                parsePreferences(
                                                        { enabled: false, settings: {} },
                                                        manifest,
                                                ),
                                        );
                                        setMessage('已恢复默认值并停用，点击保存后生效。');
                                }}
                        >
                                恢复默认 {manifest.name}
                        </button>
                        <p role="status">{message}</p>
                </fieldset>
        );
}
export function PluginSettings(): JSX.Element {
        const [configuration, setConfiguration] = useState<PluginConfiguration>();
        const [error, setError] = useState('');
        useEffect(() => {
                let isCurrent = true;
                void sendRequest({ type: 'plugins:get' })
                        .then((value) => {
                                if (isCurrent) {
                                        const snapshot = parseSnapshot(value, pluginManifests);
                                        setConfiguration(snapshot.configuration);
                                        setError(snapshot.issues.join('；'));
                                }
                        })
                        .catch((caught: unknown) => {
                                if (isCurrent) setError(getErrorMessage(caught));
                        });
                return () => {
                        isCurrent = false;
                };
        }, []);
        return (
                <section className="settings-section" aria-label="插件管理">
                        <h2>插件</h2>
                        <p>
                                插件随扩展构建，默认停用。启用即允许其使用列出的宿主能力；浏览器可选权限仍需单独授权。只接入可信代码，插件
                                API 不是安全沙箱。
                        </p>
                        {error && <p role="alert">{error}</p>}
                        {!configuration && !error && <p role="status">正在加载插件…</p>}
                        {configuration &&
                                pluginManifests.map((manifest) => {
                                        const initial = configuration[manifest.id];
                                        return initial ? (
                                                <PluginCard
                                                        key={manifest.id}
                                                        manifest={manifest}
                                                        initial={initial}
                                                />
                                        ) : null;
                                })}
                </section>
        );
}
