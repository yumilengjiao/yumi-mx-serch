import { useEffect, useState, useSyncExternalStore } from 'react';
import { extension } from '../shared/extension-api';
import { sendRequest } from '../shared/messaging';
import { getErrorMessage } from '../shared/errors';
import { bundledPlugins, pluginManifests } from './catalog';
import { createPluginServices } from './client';
import { PluginRuntime } from './runtime';
import { parseSnapshot } from './configuration';

const subscribeEmpty = (): (() => void) => () => undefined;
const emptyRevision = (): number => 0;

export function usePluginHost(): {
        readonly revision: number;
        readonly runtime: PluginRuntime | undefined;
        readonly error: string;
} {
        const [runtime, setRuntime] = useState<PluginRuntime>();
        const [error, setError] = useState('');
        useEffect(() => {
                let isCurrent = true;
                let generation = 0;
                let current: PluginRuntime | undefined;
                async function reload() {
                        const request = ++generation;
                        current?.emit({ type: 'panel:close', query: '' });
                        current?.dispose();
                        setRuntime(undefined);
                        const next = new PluginRuntime();
                        current = next;
                        try {
                                const snapshot = parseSnapshot(
                                        await sendRequest({ type: 'plugins:get' }),
                                        pluginManifests,
                                );
                                if (!isCurrent || request !== generation) {
                                        next.dispose();
                                        return;
                                }
                                setRuntime(next);
                                setError(snapshot.issues.join('；'));
                                await next.start(
                                        bundledPlugins,
                                        snapshot.configuration,
                                        createPluginServices,
                                );
                                if (!isCurrent || request !== generation) {
                                        next.dispose();
                                        return;
                                }
                                next.emit({ type: 'panel:open', query: '' });
                                setRuntime(next);
                                setError(snapshot.issues.join('；'));
                        } catch (caught) {
                                next.dispose();
                                if (isCurrent && request === generation) {
                                        setError(getErrorMessage(caught));
                                        // Core search remains available if plugin configuration is damaged.
                                        const fallback = new PluginRuntime();
                                        current = fallback;
                                        setRuntime(fallback);
                                }
                        }
                }
                const onChanged = (
                        changes: Record<string, chrome.storage.StorageChange>,
                        area: string,
                ) => {
                        if (area === 'local' && changes.plugins) void reload();
                };
                extension.storage.onChanged.addListener(onChanged);
                void reload();
                return () => {
                        isCurrent = false;
                        extension.storage.onChanged.removeListener(onChanged);
                        current?.emit({ type: 'panel:close', query: '' });
                        current?.dispose();
                };
        }, []);
        const revision = useSyncExternalStore(
                runtime?.subscribe ?? subscribeEmpty,
                runtime?.getRevision ?? emptyRevision,
        );
        return { runtime, revision, error };
}
