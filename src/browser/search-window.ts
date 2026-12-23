import { extension } from '../shared/extension-api';

const parameter = 'originTab';

export function searchWindowOrigin(url: string): number | undefined {
        if (!url.startsWith(`${extension.runtime.getURL('index.html')}?`)) return undefined;
        const value = new URL(url).searchParams.get(parameter);
        if (!value || !/^\d+$/u.test(value)) return undefined;
        const tabId = Number(value);
        return Number.isSafeInteger(tabId) ? tabId : undefined;
}

export async function openSearchWindow(
        tab: Pick<chrome.tabs.Tab, 'incognito'> & { id: number },
): Promise<void> {
        const url = new URL(extension.runtime.getURL('index.html'));
        url.searchParams.set(parameter, String(tab.id));
        await extension.windows.create({
                url: url.href,
                type: 'popup',
                width: 800,
                height: 530,
                incognito: tab.incognito,
        });
}
