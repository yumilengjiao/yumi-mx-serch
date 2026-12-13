import { useSyncExternalStore } from 'react';
import { extension } from '../../shared/extension-api';
import { defaultAppearance, parseAppearance, type Appearance } from '../../shared/appearance';
import { getErrorMessage } from '../../shared/errors';

interface Snapshot {
        readonly appearance: Appearance;
        readonly isLoaded: boolean;
        readonly error: string;
}
let snapshot: Snapshot = { appearance: defaultAppearance, isLoaded: false, error: '' };
const listeners = new Set<() => void>();
function publish(next: Snapshot) {
        snapshot = next;
        for (const listener of listeners) listener();
}
function accept(value: unknown) {
        try {
                publish({
                        appearance:
                                value === undefined ? defaultAppearance : parseAppearance(value),
                        isLoaded: true,
                        error: '',
                });
        } catch (error) {
                publish({
                        appearance: defaultAppearance,
                        isLoaded: true,
                        error: getErrorMessage(error),
                });
        }
}
function subscribe(listener: () => void) {
        listeners.add(listener);
        let isCurrent = true;
        let hasChanged = false;
        const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
                if (area !== 'local' || !changes.appearance) return;
                hasChanged = true;
                accept(changes.appearance.newValue);
        };
        extension.storage.onChanged.addListener(onChange);
        void extension.storage.local
                .get('appearance')
                .then((stored) => {
                        if (isCurrent && !hasChanged) accept(stored.appearance);
                })
                .catch((error: unknown) => {
                        if (isCurrent && !hasChanged)
                                publish({
                                        ...snapshot,
                                        isLoaded: true,
                                        error: getErrorMessage(error),
                                });
                });
        return () => {
                isCurrent = false;
                listeners.delete(listener);
                extension.storage.onChanged.removeListener(onChange);
        };
}
const getSnapshot = (): Snapshot => snapshot;
export function useAppearance(): Snapshot {
        return useSyncExternalStore(subscribe, getSnapshot);
}
export async function saveAppearance(value: Appearance): Promise<void> {
        const appearance = parseAppearance(value);
        await extension.storage.local.set({ appearance });
}
