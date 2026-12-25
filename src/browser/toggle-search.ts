import contentScript from '../content.tsx?script&iife';
import { extension, isFirefox } from '../shared/extension-api';
import { openSearchWindow, searchWindowOrigin } from './search-window';

let toggleInProgress = false;

async function openFallback(tab: chrome.tabs.Tab, tabId: number) {
        try {
                if (extension.action.openPopup) {
                        await extension.action.openPopup({ windowId: tab.windowId });
                        return;
                }
        } catch (error) {
                if (!isFirefox) throw error;
        }
        // Older Firefox requires a user gesture, which the async DOM probe loses.
        if (isFirefox) await openSearchWindow({ id: tabId, incognito: tab.incognito });
}

/** 在当前网页切换搜索面板，无法挂载时使用不依赖网页的搜索界面。 */
export async function toggleSearch(commandTab?: chrome.tabs.Tab): Promise<void> {
        if (toggleInProgress) return;
        toggleInProgress = true;
        try {
                await toggleSearchOnce(commandTab);
        } finally {
                toggleInProgress = false;
        }
}

async function toggleSearchOnce(commandTab?: chrome.tabs.Tab): Promise<void> {
        const tab =
                commandTab ??
                (await extension.tabs.query({ active: true, currentWindow: true }))[0];
        const tabId = tab?.id;
        if (!tab || tabId === undefined) return;
        if (isFirefox && tab.url && searchWindowOrigin(tab.url) !== undefined) {
                await extension.tabs.remove(tabId);
                return;
        }
        if (tab.pendingUrl || !/^(?:https?|file):/iu.test(tab.url ?? '')) {
                await openFallback(tab, tabId);
                return;
        }
        const injection = { target: { tabId }, injectImmediately: true };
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
                if (!isFirefox && !extension.action.openPopup) throw error;
        }
        await openFallback(tab, tabId);
}
