import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

const root = document.getElementById('root');
if (!root) throw new Error('缺少应用挂载节点');

createRoot(root).render(
        <StrictMode>
                <main>
                        <h1>Yumi M-x Search</h1>
                        <p>Emacs 风格的浏览器搜索</p>
                </main>
        </StrictMode>,
);
