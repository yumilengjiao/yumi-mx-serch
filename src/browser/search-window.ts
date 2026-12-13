import contentScript from '../content.tsx?script&iife';
import { extension } from '../shared/extension-api';

const windowUrl = extension.runtime.getURL('index.html?origin=');

// Keep the source tab across background worker restarts. Only the extension's
// standalone search page supplies an origin, never a page message payload.
function windowOrigin(url?: string): number | undefined {
        if (!url?.startsWith(windowUrl)) return undefined;
        const value = url.slice(windowUrl.length);
        const id = Number(value);
        return /^\d+$/u.test(value) && Number.isSafeInteger(id) ? id : undefined;
}

export function searchOrigin(sender: chrome.runtime.MessageSender): number | undefined {
        return windowOrigin(sender.url) ?? sender.tab?.id;
}

export async function toggleSearch(commandTab?: chrome.tabs.Tab): Promise<void> {
        const tab =
                commandTab ??
                (await extension.tabs.query({ active: true, currentWindow: true }))[0];
        if (tab?.id === undefined) return;
        if (windowOrigin(tab.url) !== undefined) {
                await extension.tabs.remove(tab.id);
                return;
        }
        try {
                await extension.scripting.executeScript({
                        target: { tabId: tab.id },
                        files: [contentScript],
                });
                return;
        } catch {
                // Internal pages and extension stores can reject script injection.
        }
        const parent = await extension.windows.get(tab.windowId);
        const width = Math.min(800, parent.width ?? 800);
        const height = Math.min(480, parent.height ?? 480);
        await extension.windows.create({
                type: 'popup',
                url: `${windowUrl}${tab.id}`,
                incognito: tab.incognito,
                width,
                height,
                ...(parent.left !== undefined && parent.width !== undefined
                        ? { left: parent.left + Math.round((parent.width - width) / 2) }
                        : {}),
                ...(parent.top !== undefined && parent.height !== undefined
                        ? { top: parent.top + Math.round((parent.height - height) / 2) }
                        : {}),
        });
}
