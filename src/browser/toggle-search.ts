import contentScript from '../content.tsx?script&iife';
import { extension } from '../shared/extension-api';

/** 在当前网页切换搜索面板，无法挂载时使用工具栏弹窗。 */
export async function toggleSearch(commandTab?: chrome.tabs.Tab): Promise<void> {
        const tab =
                commandTab ??
                (await extension.tabs.query({ active: true, currentWindow: true }))[0];
        if (tab?.id === undefined) return;
        const popup = () => extension.action.openPopup?.({ windowId: tab.windowId });
        if (tab.pendingUrl || !/^(?:https?|file):/iu.test(tab.url ?? '')) {
                await popup();
                return;
        }
        const injection = { target: { tabId: tab.id }, injectImmediately: true };
        try {
                const [frame] = await extension.scripting.executeScript({
                        ...injection,
                        func: () => Boolean(document.documentElement),
                });
                if (frame?.result) {
                        await extension.scripting.executeScript({
                                ...injection,
                                files: [contentScript],
                        });
                        return;
                }
        } catch (error) {
                if (!extension.action.openPopup) throw error;
        }
        await popup();
}
