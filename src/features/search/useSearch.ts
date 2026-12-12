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
): {
        readonly settings: Settings;
        readonly hasLoadedSettings: boolean;
        readonly state: SearchState;
} {
        const [settings, setSettings] = useState<Settings>();
        const [settingsError, setSettingsError] = useState('');
        const [response, setResponse] = useState<{
                readonly query: string;
                readonly state: SearchState;
        }>();
        useEffect(() => {
                let isCurrent = true;
                async function load() {
                        try {
                                const loaded = await gateway.loadSettings();
                                if (isCurrent) setSettings(loaded);
                        } catch (error) {
                                if (isCurrent) setSettingsError(getErrorMessage(error));
                        }
                }
                void load();
                return () => {
                        isCurrent = false;
                };
        }, [gateway]);
        useEffect(() => {
                if (!settings) return;
                let isCurrent = true;
                const loaded = settings;
                const timeout = setTimeout(() => {
                        void search();
                }, 80);
                async function search() {
                        try {
                                const parsed = parseQuery(query, loaded);
                                const data =
                                        parsed.hasExplicitEngine ||
                                        parsed.engineSelection !== undefined
                                                ? { items: [], warnings: [] }
                                                : await gateway.search(parsed.text);
                                if (isCurrent)
                                        setResponse({ query, state: { status: 'ready', data } });
                        } catch (error) {
                                if (isCurrent)
                                        setResponse({
                                                query,
                                                state: {
                                                        status: 'error',
                                                        error: getErrorMessage(error),
                                                },
                                        });
                        }
                }
                return () => {
                        isCurrent = false;
                        clearTimeout(timeout);
                };
        }, [gateway, query, settings]);
        const state: SearchState = settingsError
                ? { status: 'error', error: settingsError }
                : response?.query === query
                  ? response.state
                  : { status: 'loading' };
        return {
                settings: settings ?? defaultSettings,
                hasLoadedSettings: settings !== undefined,
                state,
        };
}
