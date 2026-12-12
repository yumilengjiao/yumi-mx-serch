import { useId, type JSX } from 'react';
import type { SearchEngine } from '../../shared/settings';

interface EngineRowProps {
        readonly engine: SearchEngine;
        readonly isDefault: boolean;
        readonly canDelete: boolean;
        readonly onChange: (engine: SearchEngine) => void;
        readonly onDefault: () => void;
        readonly onDelete: () => void;
}
export function EngineRow({
        engine,
        isDefault,
        canDelete,
        onChange,
        onDefault,
        onDelete,
}: EngineRowProps): JSX.Element {
        const id = useId();
        return (
                <fieldset className="engine-row">
                        <legend>{engine.name || '新搜索引擎'}</legend>
                        <div className="engine-fields">
                                <label htmlFor={`${id}-name`}>
                                        名称
                                        <input
                                                id={`${id}-name`}
                                                required
                                                maxLength={80}
                                                value={engine.name}
                                                onChange={(event) =>
                                                        onChange({
                                                                ...engine,
                                                                name: event.target.value,
                                                        })
                                                }
                                                placeholder="搜索引擎名称"
                                        />
                                </label>
                                <label htmlFor={`${id}-keyword`}>
                                        关键字
                                        <input
                                                id={`${id}-keyword`}
                                                required
                                                pattern="[a-z0-9\-]{1,16}"
                                                maxLength={16}
                                                value={engine.keyword}
                                                onChange={(event) =>
                                                        onChange({
                                                                ...engine,
                                                                keyword: event.target.value,
                                                        })
                                                }
                                                placeholder="例如 gh"
                                        />
                                </label>
                        </div>
                        <label htmlFor={`${id}-url`}>
                                搜索地址
                                <input
                                        id={`${id}-url`}
                                        required
                                        type="url"
                                        maxLength={2048}
                                        value={engine.template}
                                        onChange={(event) =>
                                                onChange({
                                                        ...engine,
                                                        template: event.target.value,
                                                })
                                        }
                                        placeholder="https://example.com/search?q={query}"
                                />
                        </label>
                        <div className="engine-actions">
                                <button
                                        type="button"
                                        className={isDefault ? 'default-engine' : ''}
                                        aria-pressed={isDefault}
                                        onClick={onDefault}
                                >
                                        {isDefault ? '默认引擎' : '设为默认'}
                                </button>
                                <button
                                        type="button"
                                        disabled={!canDelete}
                                        onClick={onDelete}
                                        aria-label={`删除 ${engine.name || '新搜索引擎'}`}
                                >
                                        删除
                                </button>
                        </div>
                </fieldset>
        );
}
