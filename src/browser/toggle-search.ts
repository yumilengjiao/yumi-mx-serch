import contentScript from '../content.tsx?script&iife';
import { extension } from '../shared/extension-api';

export async function toggleSearch(commandTab?: chrome.tabs.Tab): Promise<void> {
        const tab =
                commandTab ??
                (await extension.tabs.query({ active: true, currentWindow: true }))[0];
        if (tab?.id === undefined) return;
        // Only the current document may host the shortcut panel. Internal pages
        // cannot be scripted and must remain untouched.
        const url = tab.pendingUrl || tab.url;
        if (url && !/^(?:https?|file):/iu.test(url)) return;
        await extension.scripting.executeScript({
                target: { tabId: tab.id },
                files: [contentScript],
        });
}
