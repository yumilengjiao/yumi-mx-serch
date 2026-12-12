import type { Settings } from '../../shared/settings';
import { parseSettings } from '../../shared/settings';
import { parseSearchResponse, sendRequest, type SearchResponse } from '../../shared/messaging';
import type { SearchResult } from './model';

export interface SearchGateway {
        loadSettings(): Promise<Settings>;
        search(text: string): Promise<SearchResponse>;
        open(result: SearchResult, newTab: boolean): Promise<void>;
        openOptions(): Promise<void>;
}
export const searchGateway: SearchGateway = {
        async loadSettings() {
                return parseSettings(await sendRequest({ type: 'settings:get' }));
        },
        async search(text) {
                return parseSearchResponse(await sendRequest({ type: 'search', text }));
        },
        async open(result, newTab) {
                await sendRequest({
                        type: 'open',
                        url: result.url,
                        newTab,
                        ...(result.tabId === undefined ? {} : { tabId: result.tabId }),
                });
        },
        async openOptions() {
                await sendRequest({ type: 'options:open' });
        },
};
