import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { getErrorMessage } from '../../shared/messaging';
import { editText, getEditCommand } from './editor';
import type { SearchGateway } from './gateway';
import { parseQuery } from './model';
import type { PaletteResult as SearchResult } from '../../shared/results';
import { PluginDiagnostics } from '../../plugins/PluginDiagnostics';
import { usePluginHost } from '../../plugins/usePluginHost';
import { matchPluginKey, pluginTheme, PluginSlots } from '../../plugins/slots';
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
        }, [activeIndex]);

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
        async function openResult(result: SearchResult, newTab: boolean) {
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
                        await gateway.open(result, result.kind === 'search' || newTab);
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
                if (!input || !event.composedPath().includes(input) || event.isComposing) return;
                const isControl =
                        event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
                if (event.key === 'Escape' || (isControl && event.key === 'g')) {
                        event.preventDefault();
                        onClose();
                        return;
                }
                const binding = matchPluginKey(runtime, event);
                if (binding) {
                        event.preventDefault();
                        void executePlugin(
                                binding.pluginId,
                                binding.action,
                                binding.args
                        );
                        return;
                }
                if (
                        active?.kind === 'engine' &&
                        (event.key === ' ' || event.key === 'Tab') &&
                        !event.shiftKey &&
                        !event.ctrlKey &&
                        !event.altKey &&
                        !event.metaKey
                ) {
                        event.preventDefault();
                        void openResult(active, false);
                        return;
                }
                if (event.key === 'Enter') {
                        event.preventDefault();
                        if (active) void openResult(active, event.altKey || settings.openInNewTab);
                        return;
                }
                const isAlt = event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey;
                const direction =
                        event.key === 'ArrowDown' || (isAlt && event.key === 'n')
                                ? 1
                                : event.key === 'ArrowUp' || (isAlt && event.key === 'p')
                                  ? -1
                                  : 0;
                if (direction) {
                        event.preventDefault();
                        setSelected(
                                (activeIndex + direction + results.length) %
                                        Math.max(results.length, 1),
                        );
                        return;
                }
                if (
                        event.key === 'Tab' &&
                        !event.shiftKey &&
                        !event.ctrlKey &&
                        !event.altKey &&
                        active &&
                        'url' in active &&
                        ['tabs', 'bookmarks', 'history', 'url'].includes(active.kind)
                ) {
                        event.preventDefault();
                        updateQuery(active.url);
                        return;
                }
                const command = getEditCommand(event);
                if (!command) return;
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
                                void openResult(result, settings.openInNewTab);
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
                        {index === activeIndex && (
                                <span className="return-key" aria-hidden="true">
                                        ↵
                                </span>
                        )}
                </li>
        ));
        return (
                <section
                        ref={paletteRef}
                        className="palette"
                        aria-label="Yumi 搜索面板"
                        style={pluginTheme(runtime)}
                >
                        <header className="palette-heading">
                                <span className="wordmark">
                                        yumi<span className="wordmark-dot">.</span>
                                </span>
                                <span className="heading-description">每一次跳转，都在指尖</span>
                                <span className="mode-badge">M-x search</span>
                        </header>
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
                                        placeholder="输入 @ 选择引擎，或搜索、输入网址…"
                                        onChange={(event) => updateQuery(event.target.value)}
                                />
                                <button
                                        className="key-button"
                                        onClick={onClose}
                                        aria-label="关闭搜索"
                                >
                                        esc
                                </button>
                        </div>
                        <nav className="source-bar" aria-label="搜索范围">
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
                                        aria-pressed={parsed.engineSelection !== undefined}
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
                                <span className="engine-name">{parsed.engine.name}</span>
                        </nav>
                        <PluginSlots runtime={runtime} slot="toolbar" execute={executeSlot} />
                        <div className="results-heading">
                                <span>
                                        {parsed.engineSelection !== undefined
                                                ? '选择搜索引擎'
                                                : query
                                                  ? '匹配结果'
                                                  : '继续浏览'}
                                </span>
                                <span>{results.length} 项</span>
                        </div>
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
                                        <span aria-hidden="true">⌕</span>
                                        <strong>
                                                {parsed.engineSelection !== undefined
                                                        ? '没有匹配的搜索引擎'
                                                        : parsed.hasExplicitEngine
                                                          ? `输入搜索词，使用 ${parsed.engine.name} 搜索`
                                                          : state.status === 'loading'
                                                            ? '正在读取浏览器数据…'
                                                            : '从一个关键词开始'}
                                        </strong>
                                        <p>
                                                {parsed.engineSelection !== undefined
                                                        ? '输入 @ 查看全部引擎，或在设置中添加。'
                                                        : parsed.hasExplicitEngine
                                                          ? '按 Enter 在新标签页搜索。'
                                                          : parsed.source
                                                            ? '没有匹配结果。书签和历史记录需要在设置中授权。'
                                                            : '用 @ 选择引擎，或用 %、*、# 搜索标签页、书签和历史。'}
                                        </p>
                                </div>
                        )}
                        <PluginSlots runtime={runtime} slot="preview" execute={executeSlot} />
                        <PluginSlots runtime={runtime} slot="status" execute={executeSlot} />
                        <PluginDiagnostics runtime={runtime} />
                        {(message || pluginError) && (
                                <p role="status" className="notice">
                                        {[message, pluginError].filter(Boolean).join('；')}
                                </p>
                        )}
                        {(error || state.status === 'error') && (
                                <p role="alert" className="notice error">
                                        {error || (state.status === 'error' ? state.error : '')}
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
                                        <p>
                                                <kbd>C-a / C-e</kbd> 行首 / 行尾
                                                <kbd>C-b / C-f</kbd> 前 / 后一个字符
                                        </p>
                                        <p>
                                                <kbd>M-b / M-f</kbd> 前 / 后一个词
                                                <kbd>C-d / C-h</kbd> 删除字符
                                        </p>
                                        <p>
                                                <kbd>C-k / C-u / C-w</kbd> 剪切到末尾 / 开头 /
                                                前一个词
                                        </p>
                                        <p>
                                                <kbd>C-y</kbd> 粘贴剪切内容 <kbd>Tab</kbd>{' '}
                                                补全引擎或网址 <kbd>C-g</kbd> 关闭
                                        </p>
                                        <p>
                                                C = Ctrl，M = Alt。输入 <code>@gh react</code> 使用
                                                GitHub 搜索；输入 @ 后用空格确认引擎。
                                        </p>
                                </div>
                        )}
                        <footer className="palette-footer">
                                <span>
                                        <kbd>Alt+n</kbd>
                                        <kbd>Alt+p</kbd> 选择 <kbd>↵</kbd>{' '}
                                        {active?.kind === 'engine'
                                                ? '确认引擎'
                                                : active?.kind === 'search'
                                                  ? '新标签页搜索'
                                                  : '打开'}{' '}
                                        <kbd>Alt ↵</kbd> 新标签页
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
                                                设置
                                        </button>
                                </div>
                        </footer>
                </section>
        );
}
