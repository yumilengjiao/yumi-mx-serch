import { useEffect, useState } from 'react';
import { defaultSettings, type Settings } from '../../shared/settings';
import { getErrorMessage, type SearchResponse } from '../../shared/messaging';
import type { SearchGateway } from './gateway';
import { parseQuery } from './model';

type SearchState =
        | { readonly status: 'loading' }
        | { readonly status: 'ready'; readonly data: SearchResponse }
        | { readonly status: 'error'; readonly error: string };

export function useSearch(
        gateway: SearchGateway,
        query: string,
): { readonly settings: Settings; readonly state: SearchState } {
        const [settings, setSettings] = useState(defaultSettings);
        const [state, setState] = useState<SearchState>({ status: 'loading' });
        useEffect(() => {
                let isCurrent = true;
                const timeout = setTimeout(() => {
                        void load();
                }, 80);
                async function load() {
                        try {
                                const loaded = await gateway.loadSettings();
                                const parsed = parseQuery(query, loaded);
                                const data =
                                        parsed.hasExplicitEngine ||
                                        parsed.engineSelection !== undefined
                                                ? { items: [], warnings: [] }
                                                : await gateway.search(parsed.text);
                                if (isCurrent) {
                                        setSettings(loaded);
                                        setState({ status: 'ready', data });
                                }
                        } catch (error) {
                                if (isCurrent)
                                        setState({
                                                status: 'error',
                                                error: getErrorMessage(error),
                                        });
                        }
                }
                return () => {
                        isCurrent = false;
                        clearTimeout(timeout);
                };
        }, [gateway, query]);
        return { settings, state };
}
