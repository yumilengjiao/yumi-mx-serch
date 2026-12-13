import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Palette } from './features/search/Palette';
import { searchGateway } from './features/search/gateway';
import styles from './styles.css?inline';
import themeStyles from './features/appearance/themes.css?inline';

const existing = document.querySelector('[data-yumi-mx-root]');
if (existing) {
        existing.dispatchEvent(new Event('yumi:close'));
} else {
        const previouslyFocused = document.activeElement;
        const host = document.createElement('div');
        host.dataset.yumiMxRoot = '';
        host.dataset.extensionRoot = '';
        const shadow = host.attachShadow({ mode: 'open' });
        const stylesheet = document.createElement('style');
        stylesheet.textContent = styles + themeStyles;
        const dialog = document.createElement('dialog');
        dialog.className = 'overlay';
        dialog.setAttribute('aria-label', 'Yumi 搜索');
        const mount = document.createElement('div');
        dialog.append(mount);
        shadow.append(stylesheet, dialog);
        document.documentElement.append(host);
        const root = createRoot(mount);
        const controller = new AbortController();
        function close() {
                controller.abort();
                dialog.close();
                root.unmount();
                host.remove();
                if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
                        // dialog.close() restores focus before unmount; removing its focused
                        // subtree can clear Chromium's editing state. Re-establish it afterwards.
                        previouslyFocused.blur();
                        previouslyFocused.focus();
                }
        }
        host.addEventListener(
                'yumi:close',
                close,
                { signal: controller.signal }
        );
        dialog.addEventListener(
                'cancel',
                (event) => {
                        event.preventDefault();
                        close();
                },
                { signal: controller.signal },
        );
        dialog.addEventListener(
                'click',
                (event) => {
                        if (event.target === dialog) close();
                },
                { signal: controller.signal },
        );
        dialog.addEventListener(
                'keydown',
                (event) => event.stopPropagation(),
                {
                signal: controller.signal,
        }
        );
        root.render(
                <StrictMode>
                        <Palette gateway={searchGateway} onClose={close} />
                </StrictMode>,
        );
        dialog.showModal();
}
