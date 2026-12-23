import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { getErrorMessage } from '../../shared/messaging';
import { editText } from './editor';
import { bindings, matchShortcut } from '../../shared/shortcuts';
import type { SearchGateway } from './gateway';
import { parseQuery } from './model';
import type { PaletteResult as SearchResult } from '../../shared/results';
import { PluginDiagnostics } from '../../plugins/PluginDiagnostics';
import { usePluginHost } from '../../plugins/usePluginHost';
import { matchPluginKey, pluginTheme, PluginSlots } from '../../plugins/slots';
import { useAppearance } from '../appearance/store';
import { appearanceStyle, getTheme } from '../appearance/themes';
import type { JsonValue } from '../../plugins/api';
import { useSearch } from './useSearch';
import { usePaletteKeyboard } from './usePaletteKeyboard';

const labels = {
        tabs: '标签页',
        bookmarks: '书签',
        history: '历史',
        search: '搜索',
        url: '网址',
        engine: '引擎',
        action: '命令',
};
const symbols = {
        tabs: '▤',
        bookmarks: '☆',
        history: '◷',
        search: '⌕',
        url: '↗',
        engine: '⌕',
        action: '>',
};
interface PaletteProps {
        readonly gateway: SearchGateway;
        readonly onClose: () => void;
}

export function Palette({ gateway, onClose }: PaletteProps): JSX.Element {
        const { appearance } = useAppearance();
        const theme = getTheme(appearance);
        const [query, setQuery] = useState('');
        const [selected, setSelected] = useState(0);
        const [error, setError] = useState('');
        const [isOpening, setIsOpening] = useState(false);
        const [showHelp, setShowHelp] = useState(false);
        const paletteRef = useRef<HTMLElement>(null);
        const inputRef = useRef<HTMLInputElement>(null);
        const listRef = useRef<HTMLUListElement>(null);
        const killBuffer = useRef('');
        const actionController = useRef<AbortController | null>(null);
        const id = useId();
        const { runtime, revision, error: pluginError } = usePluginHost();
        const { settings, results, state } = useSearch(
                gateway,
                query,
                runtime,
                revision
        );
        const [message, setMessage] = useState('');
        const activeIndex = Math.min(selected, Math.max(0, results.length - 1));
        const active = results[activeIndex];
        const parsed = parseQuery(query, settings);
        const keys = settings.shortcuts;
        const warnings = state.status === 'ready' ? state.data.warnings.join('；') : '';

        useEffect(
                () => () => {
                        actionController.current?.abort();
                },
                [runtime],
        );
        useEffect(() => {
                inputRef.current?.focus();
        }, []);
        useEffect(() => {
                listRef.current
                        ?.querySelector('[aria-selected="true"]')
                        ?.scrollIntoView({ block: 'nearest' });
        }, [activeIndex, active?.id, showHelp]);

        function updateQuery(value: string) {
                actionController.current?.abort();
                setQuery(value);
                setSelected(0);
                setError('');
        }
        async function executePlugin(
                pluginId: string,
                action: string,
                args: JsonValue = null
        ) {
                if (!runtime || isOpening) return;
                const controller = new AbortController();
                actionController.current = controller;
                setIsOpening(true);
                setError('');
                try {
                        const result = await runtime.execute({
                                pluginId,
                                action,
                                args,
                                query,
                                signal: controller.signal,
                        });
                        if (controller.signal.aborted) return;
                        if (result?.query !== undefined) updateQuery(result.query);
                        if (result?.message) setMessage(result.message);
                        if (result?.close) onClose();
                } catch (caught) {
                        if (!controller.signal.aborted) setError(getErrorMessage(caught));
                } finally {
                        if (actionController.current === controller) {
                                actionController.current = null;
                                setIsOpening(false);
                        }
                }
        }
        function executeSlot(pluginId: string, action: string) {
                void executePlugin(pluginId, action);
        }
        const searchTarget = settings.searchInNewTab ? '新标签页' : '当前标签页';
        function opensInNewTab(kind: SearchResult['kind']) {
                if (kind === 'search') return settings.searchInNewTab;
                if (kind === 'tabs') return false;
                if (kind === 'url') return settings.urlInNewTab;
                return settings.openInNewTab;
        }
        async function openResult(result: SearchResult, forceNewTab = false) {
                if (result.kind === 'action') {
                        await executePlugin(
                                result.pluginId,
                                result.action,
                                result.args
                        );
                        return;
                }
                if (result.kind === 'engine') {
                        updateQuery(`@${result.keyword} `);
                        inputRef.current?.focus();
                        return;
                }
                if (isOpening) return;
                setIsOpening(true);
                setError('');
                try {
                        await gateway.open(result, {
                                newTab: forceNewTab || opensInNewTab(result.kind),
                                reuseExisting: !forceNewTab,
                        });
                        onClose();
                } catch (caught) {
                        setError(getErrorMessage(caught));
                } finally {
                        setIsOpening(false);
                }
        }
        async function openOptions() {
                try {
                        await gateway.openOptions();
                        onClose();
                } catch (caught) {
                        setError(getErrorMessage(caught));
                }
        }
        usePaletteKeyboard(paletteRef, handleKey);

        function handleKey(event: KeyboardEvent) {
                const input = inputRef.current;
                const id = matchShortcut(keys, event);
                if (id === 'close' || id === 'cancel') {
                        event.preventDefault();
                        onClose();
                        return;
                }
                if (!input || !event.composedPath().includes(input)) return;
                const binding = id ? undefined : matchPluginKey(runtime, event);
                if (binding) {
                        event.preventDefault();
                        void executePlugin(
                                binding.pluginId,
                                binding.action,
                                binding.args
                        );
                        return;
                }
                if (!id) return;
                if (id === 'options') {
                        event.preventDefault();
                        void openOptions();
                        return;
                }
                if (id === 'help') {
                        event.preventDefault();
                        setShowHelp((value) => !value);
                        return;
                }
                if (id === 'next' || id === 'down' || id === 'previous' || id === 'up') {
                        event.preventDefault();
                        const direction = id === 'next' || id === 'down' ? 1 : -1;
                        setSelected(
                                (activeIndex + direction + results.length) %
                                        Math.max(results.length, 1),
                        );
                        return;
                }
                if (id === 'newTab') {
                        event.preventDefault();
                        if (active) void openResult(active, true);
                        return;
                }
                if (id === 'submit') {
                        event.preventDefault();
                        if (active) void openResult(active);
                        return;
                }
                if (id === 'complete' || id === 'engine') {
                        if (active?.kind === 'engine') {
                                event.preventDefault();
                                void openResult(active, false);
                        } else if (
                                id === 'complete' &&
                                active &&
                                'url' in active &&
                                active.kind !== 'search'
                        ) {
                                event.preventDefault();
                                updateQuery(active.url);
                        }
                        return;
                }
                const command = id === 'killPrevious' ? 'kill-backward-word' : id;
                event.preventDefault();
                const edited = editText(
                        {
                                value: query,
                                start: input.selectionStart ?? 0,
                                end: input.selectionEnd ?? 0,
                                killBuffer: killBuffer.current,
                        },
                        command,
                );
                killBuffer.current = edited.killBuffer;
                updateQuery(edited.value);
                requestAnimationFrame(() => input.setSelectionRange(edited.start, edited.end));
        }
        const resultRows = results.map((result, index) => (
                <li
                        key={result.id}
                        id={`${id}-${index}`}
                        role="option"
                        aria-selected={index === activeIndex}
                        onPointerMove={() => setSelected(index)}
                        onClick={() => {
                                void openResult(result);
                        }}
                >
                        <span className={`result-icon ${result.kind}`} aria-hidden="true">
                                {symbols[result.kind]}
                        </span>
                        <span className="result-copy">
                                <strong>{result.title}</strong>
                                <span>{result.description}</span>
                        </span>
                        <span className="result-kind">{labels[result.kind]}</span>
                        {index === activeIndex && keys.submit && (
                                <span className="return-key" aria-hidden="true">
                                        {keys.submit === 'Enter' ? '↵' : keys.submit}
                                </span>
                        )}
                </li>
        ));
        return (
                <section
                        ref={paletteRef}
                        className="palette"
                        aria-label="Yumi 搜索面板"
                        data-theme={theme.id}
                        data-layout={theme.layout}
                        style={{
                                ...appearanceStyle(appearance),
                                ...(appearance.theme === 'solid' ? {} : pluginTheme(runtime)),
                        }}
                >
                        <div className="input-row">
                                <span className="prompt" aria-hidden="true">
                                        M-x
                                </span>
                                <input
                                        ref={inputRef}
                                        aria-label="搜索网络、标签页、书签和历史"
                                        role="combobox"
                                        aria-autocomplete="list"
                                        aria-expanded={results.length > 0}
                                        aria-controls={`${id}-results`}
                                        aria-activedescendant={
                                                active ? `${id}-${activeIndex}` : undefined
                                        }
                                        autoComplete="off"
                                        spellCheck={false}
                                        maxLength={2048}
                                        value={query}
                                        placeholder="搜索，或输入 @ 选择引擎…"
                                        onChange={(event) => updateQuery(event.target.value)}
                                />
                                <button
                                        className="key-button"
                                        onClick={onClose}
                                        aria-label="关闭搜索"
                                >
                                        {keys.close || keys.cancel || '×'}
                                </button>
                        </div>
                        <div className="palette-body">
                                <div className="palette-tools">
                                        <nav
                                                className="source-bar"
                                                aria-label="搜索范围"
                                                hidden={!showHelp}
                                        >
                                                <button
                                                        aria-pressed={
                                                                !parsed.source &&
                                                                parsed.engineSelection === undefined
                                                        }
                                                        onClick={() => {
                                                                updateQuery('');
                                                                inputRef.current?.focus();
                                                        }}
                                                >
                                                        全部
                                                </button>
                                                <button
                                                        aria-pressed={
                                                                parsed.engineSelection !== undefined
                                                        }
                                                        onClick={() => {
                                                                updateQuery('@');
                                                                inputRef.current?.focus();
                                                        }}
                                                >
                                                        引擎 <kbd>@</kbd>
                                                </button>
                                                <button
                                                        aria-pressed={parsed.source === 'tabs'}
                                                        onClick={() => {
                                                                updateQuery('% ');
                                                                inputRef.current?.focus();
                                                        }}
                                                >
                                                        标签页 <kbd>%</kbd>
                                                </button>
                                                <button
                                                        aria-pressed={parsed.source === 'bookmarks'}
                                                        onClick={() => {
                                                                updateQuery('* ');
                                                                inputRef.current?.focus();
                                                        }}
                                                >
                                                        书签 <kbd>*</kbd>
                                                </button>
                                                <button
                                                        aria-pressed={parsed.source === 'history'}
                                                        onClick={() => {
                                                                updateQuery('# ');
                                                                inputRef.current?.focus();
                                                        }}
                                                >
                                                        历史 <kbd>#</kbd>
                                                </button>
                                                <span className="engine-name">
                                                        {parsed.engine.name}
                                                </span>
                                        </nav>
                                        <PluginSlots
                                                runtime={runtime}
                                                slot="toolbar"
                                                execute={executeSlot}
                                        />
                                </div>
                                <div className="candidate-area">
                                        <ul
                                                ref={listRef}
                                                id={`${id}-results`}
                                                role="listbox"
                                                aria-label="搜索结果"
                                                className="results"
                                        >
                                                {resultRows}
                                        </ul>
                                        {results.length === 0 && (
                                                <div className="empty-state">
                                                        <strong>
                                                                {parsed.engineSelection !==
                                                                undefined
                                                                        ? '没有匹配的搜索引擎'
                                                                        : parsed.hasExplicitEngine
                                                                          ? `输入搜索词，使用 ${parsed.engine.name} 搜索`
                                                                          : state.status ===
                                                                              'loading'
                                                                            ? '正在读取浏览器数据…'
                                                                            : '从一个关键词开始'}
                                                        </strong>
                                                        <p>
                                                                {parsed.engineSelection !==
                                                                undefined
                                                                        ? '输入 @ 查看全部引擎，或在设置中添加。'
                                                                        : parsed.hasExplicitEngine
                                                                          ? keys.submit
                                                                                  ? `按 ${keys.submit} 在${searchTarget}搜索。`
                                                                                  : '点击候选搜索。'
                                                                          : parsed.source
                                                                            ? '没有匹配结果。书签和历史记录需要在设置中授权。'
                                                                            : '用 @ 选择引擎，或用 %、*、# 搜索标签页、书签和历史。'}
                                                        </p>
                                                </div>
                                        )}
                                </div>
                                <div className="palette-extras">
                                        <PluginSlots
                                                runtime={runtime}
                                                slot="preview"
                                                execute={executeSlot}
                                        />
                                        <PluginSlots
                                                runtime={runtime}
                                                slot="status"
                                                execute={executeSlot}
                                        />
                                        {showHelp && <PluginDiagnostics runtime={runtime} />}
                                        {(message || pluginError) && (
                                                <p role="status" className="notice">
                                                        {[message, pluginError]
                                                                .filter(Boolean)
                                                                .join('；')}
                                                </p>
                                        )}
                                        {(error || state.status === 'error') && (
                                                <p role="alert" className="notice error">
                                                        {error ||
                                                                (state.status === 'error'
                                                                        ? state.error
                                                                        : '')}
                                                </p>
                                        )}
                                        {warnings && (
                                                <p role="status" className="notice">
                                                        {warnings}
                                                </p>
                                        )}
                                        {isOpening && (
                                                <p role="status" className="notice">
                                                        正在打开…
                                                </p>
                                        )}
                                        {showHelp && (
                                                <div className="help">
                                                        {bindings.map(
                                                                ([key, label]) =>
                                                                        keys[key] && (
                                                                                <span key={key}>
                                                                                        <kbd>
                                                                                                {
                                                                                                        keys[
                                                                                                                key
                                                                                                        ]
                                                                                                }
                                                                                        </kbd>{' '}
                                                                                        {label}
                                                                                </span>
                                                                        ),
                                                        )}
                                                </div>
                                        )}
                                </div>
                        </div>
                        <footer className="palette-footer">
                                <span>
                                        {(keys.next || keys.down || keys.previous || keys.up) && (
                                                <>
                                                        {(keys.next || keys.down) && (
                                                                <kbd>{keys.next || keys.down}</kbd>
                                                        )}
                                                        {(keys.previous || keys.up) && (
                                                                <kbd>
                                                                        {keys.previous || keys.up}
                                                                </kbd>
                                                        )}{' '}
                                                        选择{' '}
                                                </>
                                        )}
                                        <kbd>{keys.submit || '点击'}</kbd>{' '}
                                        {active?.kind === 'engine'
                                                ? '确认引擎'
                                                : active?.kind === 'search'
                                                  ? `${searchTarget}搜索`
                                                  : active?.kind === 'url'
                                                    ? settings.urlInNewTab
                                                            ? '新标签页打开'
                                                            : '当前标签页打开'
                                                    : '打开'}{' '}
                                        {keys.newTab &&
                                                active &&
                                                active.kind !== 'engine' &&
                                                active.kind !== 'action' &&
                                                !opensInNewTab(active.kind) && (
                                                        <>
                                                                <kbd>{keys.newTab}</kbd> 新标签页
                                                        </>
                                                )}
                                </span>
                                <div>
                                        <button
                                                aria-expanded={showHelp}
                                                onClick={() => setShowHelp((value) => !value)}
                                        >
                                                快捷键
                                        </button>
                                        <button
                                                onClick={() => {
                                                        void openOptions();
                                                }}
                                        >
                                                外观与设置
                                        </button>
                                </div>
                        </footer>
                </section>
        );
}
