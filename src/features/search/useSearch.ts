import { useEffect, useState } from 'react';
import { defaultSettings, type Settings } from '../../shared/settings';
import { getErrorMessage, type SearchResponse } from '../../shared/messaging';
import type { PaletteResult } from '../../shared/results';
import type { PluginRuntime } from '../../plugins/runtime';
import { collectResults, extendSettings, transformInput } from '../../plugins/search';
import type { SearchGateway } from './gateway';
import { getResults, parseQuery } from './model';

type SearchState =
        | { readonly status: 'loading' }
        | { readonly status: 'ready'; readonly data: SearchResponse }
        | { readonly status: 'error'; readonly error: string };

export function useSearch(
        gateway: SearchGateway,
        query: string,
        runtime: PluginRuntime | undefined,
        revision: number,
): {
        readonly settings: Settings;
        readonly results: readonly PaletteResult[];
        readonly state: SearchState;
} {
        const [loadedSettings, setSettings] = useState<Settings>();
        const [settingsError, setSettingsError] = useState('');
        const [response, setResponse] = useState<{
                readonly query: string;
                readonly revision: number;
                readonly runtime: PluginRuntime;
                readonly results: readonly PaletteResult[];
                readonly state: SearchState;
        }>();
        const settings =
                loadedSettings && runtime
                        ? extendSettings(loadedSettings, runtime)
                        : defaultSettings;
        useEffect(() => {
                let isCurrent = true;
                void gateway
                        .loadSettings()
                        .then((loaded) => {
                                if (isCurrent) setSettings(loaded);
                        })
                        .catch((error: unknown) => {
                                if (isCurrent) setSettingsError(getErrorMessage(error));
                        });
                return () => {
                        isCurrent = false;
                };
        }, [gateway]);
        useEffect(() => {
                if (!loadedSettings || !runtime) return;
                const host = runtime;
                const loaded = extendSettings(loadedSettings, host);
                const controller = new AbortController();
                host.emit({ type: 'query:change', query });
                const timeout = setTimeout(() => {
                        void search();
                }, 80);
                async function search() {
                        try {
                                const text = await transformInput(host, {
                                        query,
                                        signal: controller.signal,
                                });
                                const parsed = parseQuery(text, loaded);
                                const data =
                                        parsed.hasExplicitEngine ||
                                        parsed.engineSelection !== undefined ||
                                        text.trimStart().startsWith('>')
                                                ? { items: [], warnings: [] }
                                                : await gateway.search(parsed.text);
                                const base = getResults(
                                        text,
                                        loaded,
                                        data.items
                                );
                                const results = await collectResults(
                                        host,
                                        base,
                                        {
                                        query: text,
                                        signal: controller.signal,
                                }
                                );
                                if (!controller.signal.aborted) {
                                        host.emit({ type: 'results:change', query });
                                        setResponse({
                                                revision,
                                                query,
                                                runtime: host,
                                                results,
                                                state: { status: 'ready', data },
                                        });
                                }
                        } catch (error) {
                                if (!controller.signal.aborted)
                                        setResponse({
                                                revision,
                                                query,
                                                runtime: host,
                                                results: [],
                                                state: {
                                                        status: 'error',
                                                        error: getErrorMessage(error),
                                                },
                                        });
                        }
                }
                return () => {
                        controller.abort();
                        clearTimeout(timeout);
                };
        }, [gateway, query, loadedSettings, runtime, revision]);
        const isCurrent =
                response?.query === query &&
                response.runtime === runtime &&
                response.revision === revision;
        const state: SearchState = settingsError
                ? { status: 'error', error: settingsError }
                : isCurrent
                  ? response.state
                  : { status: 'loading' };
        return { settings, results: isCurrent ? response.results : [], state };
}
