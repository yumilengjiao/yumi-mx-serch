import type { Settings } from '../../shared/settings';
import { parseSettings } from '../../shared/settings';
import { parseSearchResponse, sendRequest, type SearchResponse } from '../../shared/messaging';
import type { OpenResult } from './model';

export interface SearchGateway {
        loadSettings(): Promise<Settings>;
        search(text: string): Promise<SearchResponse>;
        open(
                result: OpenResult,
                options: { newTab: boolean; reuseExisting: boolean },
        ): Promise<void>;
        openOptions(): Promise<void>;
}
export const searchGateway: SearchGateway = {
        async loadSettings() {
                return parseSettings(await sendRequest({ type: 'settings:get' }));
        },
        async search(text) {
                return parseSearchResponse(await sendRequest({ type: 'search', text }));
        },
        async open(result, options) {
                await sendRequest({
                        type: 'open',
                        url: result.url,
                        ...options,
                        ...(result.tabId === undefined ? {} : { tabId: result.tabId }),
                });
        },
        async openOptions() {
                await sendRequest({ type: 'options:open' });
        },
};
