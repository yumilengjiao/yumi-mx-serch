import { useEffect, useId, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { getErrorMessage } from '../../shared/messaging';
import { editText, getEditCommand } from './editor';
import type { SearchGateway } from './gateway';
import { getResults, parseQuery, type SearchResult } from './model';
import { useSearch } from './useSearch';

const labels = { tabs: '标签页', bookmarks: '书签', history: '历史', search: '搜索', url: '网址' };
const symbols = { tabs: '▤', bookmarks: '☆', history: '◷', search: '⌕', url: '↗' };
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
        const inputRef = useRef<HTMLInputElement>(null);
        const listRef = useRef<HTMLUListElement>(null);
        const killBuffer = useRef('');
        const id = useId();
        const { settings, state } = useSearch(gateway, query);
        const items = state.status === 'ready' ? state.data.items : [];
        const results = getResults(
                query,
                settings,
                items
        );
        const activeIndex = Math.min(selected, Math.max(0, results.length - 1));
        const active = results[activeIndex];
        const parsed = parseQuery(query, settings);
        const warnings = state.status === 'ready' ? state.data.warnings.join('；') : '';

        useEffect(() => {
                inputRef.current?.focus();
        }, []);
        useEffect(() => {
                listRef.current
                        ?.querySelector('[aria-selected="true"]')
                        ?.scrollIntoView({ block: 'nearest' });
        }, [activeIndex]);

        function updateQuery(value: string) {
                setQuery(value);
                setSelected(0);
                setError('');
        }
        async function openResult(result: SearchResult, newTab: boolean) {
                if (isOpening) return;
                setIsOpening(true);
                setError('');
                try {
                        await gateway.open(result, newTab);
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
        function handleKey(event: KeyboardEvent<HTMLInputElement>) {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (
                        event.key === 'Escape' ||
                        (event.ctrlKey && !event.altKey && event.key === 'g')
                ) {
                        event.preventDefault();
                        onClose();
                        return;
                }
                if (event.key === 'Enter') {
                        event.preventDefault();
                        if (active) void openResult(active, event.altKey || settings.openInNewTab);
                        return;
                }
                const direction =
                        event.key === 'ArrowDown' ||
                        (event.ctrlKey && !event.altKey && event.key === 'n')
                                ? 1
                                : event.key === 'ArrowUp' ||
                                    (event.ctrlKey && !event.altKey && event.key === 'p')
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
                        ['tabs', 'bookmarks', 'history', 'url'].includes(active.kind)
                ) {
                        event.preventDefault();
                        updateQuery(active.url);
                        return;
                }
                const command = getEditCommand(event);
                if (!command) return;
                event.preventDefault();
                const input = event.currentTarget;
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
                <section className="palette" aria-label="Yumi 搜索面板">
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
                                        placeholder="搜索，或输入网址…"
                                        onChange={(event) => updateQuery(event.target.value)}
                                        onKeyDown={handleKey}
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
                                        aria-pressed={!parsed.source}
                                        onClick={() => {
                                                updateQuery('');
                                                inputRef.current?.focus();
                                        }}
                                >
                                        全部
                                </button>
                                <button
                                        aria-pressed={parsed.source === 'tabs'}
                                        onClick={() => {
                                                updateQuery('@ ');
                                                inputRef.current?.focus();
                                        }}
                                >
                                        标签页 <kbd>@</kbd>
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
                        <div className="results-heading">
                                <span>{query ? '匹配结果' : '继续浏览'}</span>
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
                                                {state.status === 'loading'
                                                        ? '正在读取浏览器数据…'
                                                        : '从一个关键词开始'}
                                        </strong>
                                        <p>
                                                {parsed.source
                                                        ? '没有匹配结果。书签和历史记录需要在设置中授权。'
                                                        : '搜索网页，或用 @、*、# 找到你的浏览记录。'}
                                        </p>
                                </div>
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
                                                <kbd>C-y</kbd> 粘贴剪切内容 <kbd>Tab</kbd> 补全网址{' '}
                                                <kbd>C-g</kbd> 关闭
                                        </p>
                                        <p>
                                                C = Ctrl，M = Alt。输入 <code>gh react</code> 使用
                                                GitHub 搜索。
                                        </p>
                                </div>
                        )}
                        <footer className="palette-footer">
                                <span>
                                        <kbd>C-n</kbd>
                                        <kbd>C-p</kbd> 选择 <kbd>↵</kbd> 打开 <kbd>Alt ↵</kbd>{' '}
                                        新标签页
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
