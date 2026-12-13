import type { CSSProperties, JSX } from 'react';
import type { PluginRuntime } from './runtime';
import type { UIContribution, JsonValue } from './api';
import { normalizeKey } from './validation';

export function pluginTheme(runtime: PluginRuntime | undefined): CSSProperties {
        const tokens: Record<string, string> = {};
        for (const entry of runtime?.contributions ?? []) {
                if (entry.value.type === 'theme')
                        for (const [key, value] of Object.entries(entry.value.tokens))
                                tokens[`--${key}`] = value;
        }
        return tokens;
}
export function matchPluginKey(
        runtime: PluginRuntime | undefined,
        event: KeyboardEvent,
): { readonly pluginId: string; readonly action: string; readonly args: JsonValue } | undefined {
        if (event.key.length !== 1 || event.key === '+') return undefined;
        const modifiers = [
                event.altKey ? 'Alt' : '',
                event.ctrlKey ? 'Ctrl' : '',
                event.shiftKey ? 'Shift' : '',
                event.metaKey ? 'Meta' : '',
        ].filter(Boolean);
        if (!modifiers.length) return undefined;
        const key = normalizeKey([...modifiers, event.key.toLowerCase()].join('+'));
        for (const { pluginId, value } of runtime?.contributions ?? []) {
                if (value.type === 'keybinding' && normalizeKey(value.key) === key)
                        return { pluginId, action: value.action, args: value.args ?? null };
        }
        return undefined;
}
export function PluginSlots({
        runtime,
        slot,
        execute,
}: {
        readonly runtime: PluginRuntime | undefined;
        readonly slot: UIContribution['slot'];
        readonly execute: (pluginId: string, action: string) => void;
}): JSX.Element {
        return (
                <>
                        {runtime?.contributions.map(({ pluginId, value }) => {
                                if (value.type !== 'ui' || value.slot !== slot) return null;
                                const action = value.action;
                                return (
                                        <div className="notice" key={`${pluginId}/${value.id}`}>
                                                {action ? (
                                                        <button
                                                                onClick={() =>
                                                                        execute(pluginId, action)
                                                                }
                                                        >
                                                                {value.title}
                                                        </button>
                                                ) : (
                                                        <strong>{value.title}</strong>
                                                )}{' '}
                                                {value.text}
                                        </div>
                                );
                        })}
                </>
        );
}
