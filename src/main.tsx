import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Palette } from './features/search/Palette';
import { searchGateway } from './features/search/gateway';
import { extension } from './shared/extension-api';
import './styles.css';
import './features/appearance/themes.css';

extension.runtime.onMessage.addListener((message: unknown) => {
        if (
                typeof message === 'object' &&
                message !== null &&
                Reflect.get(message, 'type') === 'popup:close'
        )
                window.close();
});
window.addEventListener(
        'keydown',
        (event) => {
                if (
                        !event.altKey ||
                        event.ctrlKey ||
                        event.metaKey ||
                        event.shiftKey ||
                        event.key.toLowerCase() !== 'x'
                )
                        return;
                event.preventDefault();
                event.stopImmediatePropagation();
                window.close();
        },
        true,
);

const root = document.getElementById('root');
if (!root) throw new Error('缺少应用挂载节点');
createRoot(root).render(
        <StrictMode>
                <main className="popup-shell">
                        <Palette gateway={searchGateway} onClose={() => window.close()} />
                </main>
        </StrictMode>,
);
