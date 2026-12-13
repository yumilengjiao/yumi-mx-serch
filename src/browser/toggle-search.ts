import contentScript from '../content.tsx?script&iife';
import { extension } from '../shared/extension-api';

export async function toggleSearch(commandTab?: chrome.tabs.Tab): Promise<void> {
        const tab =
                commandTab ??
                (await extension.tabs.query({ active: true, currentWindow: true }))[0];
        if (tab?.id === undefined) return;
        const url = tab.pendingUrl || tab.url || '';
        // Chromium protects its built-in new tab from content scripts.
        if (/^chrome:\/\/(?:newtab|new-tab-page)\/?(?:[?#].*)?$/u.test(url)) {
                await extension.action.openPopup?.({ windowId: tab.windowId });
                return;
        }
        if (url && !/^(?:https?|file):/iu.test(url)) return;
        await extension.scripting.executeScript({
                target: { tabId: tab.id },
                files: [contentScript],
        });
}
