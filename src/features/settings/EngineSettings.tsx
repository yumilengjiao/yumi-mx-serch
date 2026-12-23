import { useId, useRef, useState, type FormEvent, type JSX } from 'react';
import { defaultSettings, type SearchEngine, type Settings } from '../../shared/settings';
import { getErrorMessage } from '../../shared/messaging';
import { EngineRow } from './EngineRow';

export type EngineConfiguration = Pick<Settings, 'engines' | 'defaultEngineId'>;

interface EngineSettingsProps {
        readonly configuration: EngineConfiguration;
        readonly disabled: boolean;
        readonly onSave: (configuration: EngineConfiguration) => Promise<void>;
}

/** 打开搜索引擎管理弹窗，并独立编辑和保存引擎配置。 */
export function EngineSettings({
        configuration,
        disabled,
        onSave,
}: EngineSettingsProps): JSX.Element {
        const dialog = useRef<HTMLDialogElement>(null);
        const title = useId();
        const [draft, setDraft] = useState(configuration);
        const [isSaving, setIsSaving] = useState(false);
        const [error, setError] = useState('');

        function openDialog() {
                setDraft(configuration);
                setError('');
                dialog.current?.showModal();
        }

        async function save(event: FormEvent<HTMLFormElement>) {
                event.preventDefault();
                if (isSaving) return;
                setError('');
                setIsSaving(true);
                try {
                        await onSave(draft);
                        dialog.current?.close();
                } catch (error) {
                        setError(getErrorMessage(error));
                } finally {
                        setIsSaving(false);
                }
        }

        function updateEngine(engine: SearchEngine) {
                setDraft((current) => ({
                        ...current,
                        engines: current.engines.map((item) =>
                                item.id === engine.id ? engine : item,
                        ),
                }));
        }

        function removeEngine(id: string) {
                setDraft((current) => {
                        const engines = current.engines.filter((engine) => engine.id !== id);
                        return {
                                engines,
                                defaultEngineId:
                                        current.defaultEngineId === id
                                                ? (engines[0]?.id ?? '')
                                                : current.defaultEngineId,
                        };
                });
        }

        function addEngine() {
                const engine = { id: crypto.randomUUID(), name: '', keyword: '', template: '' };
                setDraft((current) => ({ ...current, engines: [...current.engines, engine] }));
        }

        return (
                <section className="settings-section">
                        <h2>搜索引擎</h2>
                        <button
                                type="button"
                                className="secondary"
                                aria-haspopup="dialog"
                                disabled={disabled}
                                onClick={openDialog}
                        >
                                管理搜索引擎
                        </button>
                        <dialog
                                ref={dialog}
                                className="engine-dialog"
                                aria-labelledby={title}
                                onCancel={(event) => {
                                        if (isSaving) event.preventDefault();
                                }}
                        >
                                <form onSubmit={(event) => void save(event)}>
                                        <fieldset className="engine-form" disabled={isSaving}>
                                                <header className="engine-dialog-header">
                                                        <h2 id={title}>管理搜索引擎</h2>
                                                </header>
                                                <div className="engine-dialog-content">
                                                        <p>
                                                                输入 @
                                                                选择引擎，空格后输入搜索词，例如{' '}
                                                                <code>@gh react</code>。地址中的{' '}
                                                                <code>{'{query}'}</code>{' '}
                                                                会替换为搜索词。
                                                        </p>
                                                        <div className="engine-list">
                                                                {draft.engines.map((engine) => (
                                                                        <EngineRow
                                                                                key={engine.id}
                                                                                engine={engine}
                                                                                isDefault={
                                                                                        draft.defaultEngineId ===
                                                                                        engine.id
                                                                                }
                                                                                canDelete={
                                                                                        draft
                                                                                                .engines
                                                                                                .length >
                                                                                        1
                                                                                }
                                                                                onChange={
                                                                                        updateEngine
                                                                                }
                                                                                onDefault={() =>
                                                                                        setDraft(
                                                                                                (
                                                                                                        current,
                                                                                                ) => ({
                                                                                                        ...current,
                                                                                                        defaultEngineId:
                                                                                                                engine.id,
                                                                                                }),
                                                                                        )
                                                                                }
                                                                                onDelete={() =>
                                                                                        removeEngine(
                                                                                                engine.id,
                                                                                        )
                                                                                }
                                                                        />
                                                                ))}
                                                        </div>
                                                        <button
                                                                type="button"
                                                                className="secondary"
                                                                disabled={
                                                                        draft.engines.length >= 30
                                                                }
                                                                onClick={addEngine}
                                                        >
                                                                + 添加搜索引擎
                                                        </button>
                                                </div>
                                                <footer className="engine-dialog-footer">
                                                        {error && <p role="alert">{error}</p>}
                                                        <div className="engine-dialog-actions">
                                                                <button
                                                                        type="button"
                                                                        className="secondary"
                                                                        onClick={() =>
                                                                                setDraft({
                                                                                        engines: defaultSettings.engines,
                                                                                        defaultEngineId:
                                                                                                defaultSettings.defaultEngineId,
                                                                                })
                                                                        }
                                                                >
                                                                        恢复默认引擎
                                                                </button>
                                                                <button
                                                                        type="button"
                                                                        className="secondary"
                                                                        onClick={() =>
                                                                                dialog.current?.close()
                                                                        }
                                                                >
                                                                        取消
                                                                </button>
                                                                <button
                                                                        type="submit"
                                                                        className="primary"
                                                                >
                                                                        {isSaving
                                                                                ? '正在保存…'
                                                                                : '保存搜索引擎'}
                                                                </button>
                                                        </div>
                                                </footer>
                                        </fieldset>
                                </form>
                        </dialog>
                </section>
        );
}
