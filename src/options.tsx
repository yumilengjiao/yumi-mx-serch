import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Options } from './features/settings/Options';
import { extension } from './shared/extension-api';
import { parseSettings, defaultSettings } from './shared/settings';
import { getErrorMessage, sendRequest } from './shared/messaging';
import './styles.css';
import './features/settings/options.css';
import './features/appearance/themes.css';
import './features/appearance/appearance.css';

const mount = document.getElementById('root');
if (!mount) throw new Error('缺少应用挂载节点');
const root = createRoot(mount);

async function initialize() {
        try {
                const [stored, bookmarks, history] = await Promise.all([
                        sendRequest({ type: 'settings:get' }),
                        extension.permissions.contains({ permissions: ['bookmarks'] }),
                        extension.permissions.contains({ permissions: ['history'] }),
                ]);
                root.render(
                        <StrictMode>
                                <Options
                                        initialSettings={parseSettings(stored)}
                                        initialPermissions={{ bookmarks, history }}
                                />
                        </StrictMode>,
                );
        } catch (error) {
                root.render(
                        <main className="options-shell">
                                <h1>无法读取设置</h1>
                                <p role="alert">{getErrorMessage(error)}</p>
                                <button
                                        className="primary"
                                        onClick={() => {
                                                root.render(
                                                        <StrictMode>
                                                                <Options
                                                                        initialSettings={
                                                                                defaultSettings
                                                                        }
                                                                        initialPermissions={{
                                                                                bookmarks: false,
                                                                                history: false,
                                                                        }}
                                                                />
                                                        </StrictMode>,
                                                );
                                        }}
                                >
                                        使用默认设置编辑
                                </button>
                        </main>,
                );
        }
}
void initialize();
