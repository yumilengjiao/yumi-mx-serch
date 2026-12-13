import { useState, type JSX } from 'react';
import type { Appearance } from '../../shared/appearance';
import { getErrorMessage } from '../../shared/errors';
import { themes, appearanceStyle } from './themes';
import { useAppearance, saveAppearance } from './store';
import type { KeyboardShortcuts } from '../../shared/shortcuts';
import { AppearancePreview } from './AppearancePreview';
import { ColorWheel } from './ColorWheel';

export function AppearanceSettings({
        shortcuts,
}: {
        readonly shortcuts: KeyboardShortcuts;
}): JSX.Element {
        const { appearance, isLoaded, error } = useAppearance();
        const [draft, setDraft] = useState<Appearance>();
        const [status, setStatus] = useState('');
        const [hasInvalidColor, setHasInvalidColor] = useState(false);
        const [isSaving, setIsSaving] = useState(false);
        const value = draft ?? appearance;
        async function save() {
                setIsSaving(true);
                setStatus('');
                try {
                        await saveAppearance(value);
                        setDraft(undefined);
                        setStatus('外观已保存，已打开的搜索面板会同步更新。');
                } catch (caught) {
                        setStatus(getErrorMessage(caught));
                } finally {
                        setIsSaving(false);
                }
        }
        return (
                <section
                        id="appearance"
                        className="settings-section appearance-settings"
                        aria-label="外观设置"
                >
                        <div className="appearance-title">
                                <div>
                                        <h2>外观</h2>
                                </div>
                                <span className="appearance-count">10 + 1 款内置外观</span>
                        </div>
                        <p>选择一种气质，或调出只属于你的颜色。先预览，满意后保存。</p>
                        {error && <p role="alert">{error}，可重新选择外观并保存。</p>}
                        <fieldset className="appearance-fields" disabled={!isLoaded || isSaving}>
                                <legend className="visually-hidden">内置样式</legend>
                                <div className="theme-grid">
                                        {themes.map((theme) => (
                                                <label className="theme-choice" key={theme.id}>
                                                        <input
                                                                type="radio"
                                                                name="appearance-theme"
                                                                value={theme.id}
                                                                checked={value.theme === theme.id}
                                                                onChange={() => {
                                                                        setHasInvalidColor(false);
                                                                        setDraft({
                                                                                ...value,
                                                                                theme: theme.id,
                                                                        });
                                                                        setStatus('');
                                                                }}
                                                        />
                                                        <span
                                                                className="theme-swatch"
                                                                data-theme={theme.id}
                                                                style={appearanceStyle({
                                                                        ...value,
                                                                        theme: theme.id,
                                                                })}
                                                                aria-hidden="true"
                                                        >
                                                                <span className="swatch-top" />
                                                                <span className="swatch-line selected" />
                                                                <span className="swatch-line" />
                                                                <span className="swatch-line short" />
                                                                <span className="swatch-dot" />
                                                        </span>
                                                        <span className="theme-name">
                                                                {theme.name}
                                                        </span>
                                                        <span className="theme-subtitle">
                                                                {theme.subtitle}
                                                        </span>
                                                </label>
                                        ))}
                                </div>
                                {value.theme === 'solid' && (
                                        <ColorWheel
                                                value={value}
                                                onChange={(next) => {
                                                        setDraft(next);
                                                        setStatus('');
                                                }}
                                                onValidityChange={setHasInvalidColor}
                                        />
                                )}
                                <AppearancePreview value={value} shortcuts={shortcuts} />
                                <div className="appearance-actions">
                                        <button
                                                type="button"
                                                className="primary"
                                                disabled={
                                                        value.theme === 'solid' && hasInvalidColor
                                                }
                                                onClick={() => {
                                                        void save();
                                                }}
                                        >
                                                {isSaving ? '正在保存…' : '保存外观'}
                                        </button>
                                        <span role="status">
                                                {status ||
                                                        (draft
                                                                ? '预览中的修改尚未保存'
                                                                : '当前外观')}
                                        </span>
                                </div>
                        </fieldset>
                </section>
        );
}
