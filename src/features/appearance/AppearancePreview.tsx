import type { KeyboardShortcuts } from '../../shared/shortcuts';
import type { JSX } from 'react';
import type { Appearance } from '../../shared/appearance';
import { appearanceStyle, getTheme } from './themes';

export function AppearancePreview({
        value,
        shortcuts,
}: {
        readonly value: Appearance;
        readonly shortcuts: KeyboardShortcuts;
}): JSX.Element {
        const theme = getTheme(value);
        return (
                <div className="appearance-preview" aria-label="搜索面板外观预览">
                        <section
                                className="palette preview-palette"
                                data-theme={theme.id}
                                data-layout={theme.layout}
                                style={appearanceStyle(value)}
                        >
                                <div className="input-row">
                                        <span className="prompt">M-x</span>
                                        <span className="preview-query">@gh design systems</span>
                                        <span className="key-button">
                                                {shortcuts.close || shortcuts.cancel || '×'}
                                        </span>
                                </div>
                                <ul className="results">
                                        <li data-preview-selected="true">
                                                <span className="result-icon">⌕</span>
                                                <span className="result-copy">
                                                        <strong>
                                                                使用 GitHub 搜索 design systems
                                                        </strong>
                                                </span>
                                                <span className="result-kind">搜索</span>
                                                {shortcuts.submit && (
                                                        <span className="return-key">
                                                                {shortcuts.submit === 'Enter'
                                                                        ? '↵'
                                                                        : shortcuts.submit}
                                                        </span>
                                                )}
                                        </li>
                                        <li>
                                                <span className="result-icon">▤</span>
                                                <span className="result-copy">
                                                        <strong>设计系统文档</strong>
                                                        <span>已打开的标签页</span>
                                                </span>
                                                <span className="result-kind">标签页</span>
                                        </li>
                                        <li>
                                                <span className="result-icon">☆</span>
                                                <span className="result-copy">
                                                        <strong>收藏的灵感</strong>
                                                        <span>书签</span>
                                                </span>
                                                <span className="result-kind">书签</span>
                                        </li>
                                </ul>
                                <footer className="palette-footer">
                                        <span>
                                                {[
                                                        shortcuts.next || shortcuts.down,
                                                        shortcuts.previous || shortcuts.up,
                                                ]
                                                        .filter(Boolean)
                                                        .join(' / ')}{' '}
                                                选择 · {shortcuts.submit || '点击'} 打开
                                        </span>
                                        <span>1 / 3</span>
                                </footer>
                        </section>
                </div>
        );
}
