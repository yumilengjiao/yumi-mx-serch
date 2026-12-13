import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Palette } from './features/search/Palette';
import { searchGateway } from './features/search/gateway';
import './styles.css';
import './features/appearance/themes.css';

if (new URLSearchParams(location.search).has('origin')) {
        document.body.className = 'search-window';
}
const root = document.getElementById('root');
if (!root) throw new Error('缺少应用挂载节点');
createRoot(root).render(
        <StrictMode>
                <main className="popup-shell">
                        <Palette gateway={searchGateway} onClose={() => window.close()} />
                </main>
        </StrictMode>,
);
