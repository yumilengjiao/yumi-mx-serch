import type { BrowserItem } from '../shared/search';
import type { SearchEngine, Settings } from '../shared/settings';
import type { PaletteResult } from '../shared/results';

import type { JsonValue } from '../shared/json';
export type { JsonValue } from '../shared/json';

export type Disposable = () => void;
export type Capability =
        | 'storage'
        | 'browser.tabs'
        | 'browser.bookmarks'
        | 'browser.history'
        | 'browser.open'
        | 'settings.read'
        | 'network';
export interface SettingField {
        readonly id: string;
        readonly label: string;
        readonly type: 'text' | 'boolean' | 'number';
        readonly default: string | boolean | number;
}
export interface PluginManifest {
        readonly id: string;
        readonly name: string;
        readonly description: string;
        readonly version: string;
        readonly apiVersion: 1;
        readonly capabilities: readonly Capability[];
        readonly origins?: readonly string[];
        readonly keybindings?: readonly KeybindingContribution[];
        readonly dependencies?: Readonly<Record<string, string>>;
        readonly settings?: readonly SettingField[];
}
export interface PluginPreferences {
        readonly keybindings?: Readonly<Record<string, string | null>>;
        readonly enabled: boolean;
        readonly settings: Readonly<Record<string, string | boolean | number>>;
}
export type PluginConfiguration = Readonly<Record<string, PluginPreferences>>;
export interface Invocation {
        readonly query: string;
        readonly signal: AbortSignal;
}
export interface ActionResult {
        readonly query?: string;
        readonly message?: string;
        readonly close?: boolean;
}
export interface PluginResult {
        readonly id: string;
        readonly title: string;
        readonly description: string;
        readonly action: string;
        readonly args?: JsonValue;
}
export interface ActionContribution {
        readonly type: 'action';
        readonly id: string;
        readonly title: string;
        readonly description: string;
        readonly validateArgs?: (args: JsonValue) => JsonValue;
        execute(
                args: JsonValue,
                invocation: Invocation,
        ): Promise<ActionResult | void> | ActionResult | void;
}
export interface ProviderContribution {
        readonly type: 'provider';
        readonly id: string;
        provide(invocation: Invocation): Promise<readonly PluginResult[]> | readonly PluginResult[];
}
export interface InputContribution {
        readonly type: 'input';
        readonly id: string;
        transform(invocation: Invocation): Promise<string> | string;
}
export interface PipelineContribution {
        readonly type: 'pipeline';
        readonly id: string;
        transform(
                results: readonly PaletteResult[],
                invocation: Invocation,
        ): Promise<readonly PaletteResult[]> | readonly PaletteResult[];
}
export interface KeybindingContribution {
        readonly type: 'keybinding';
        readonly id: string;
        readonly key: string;
        readonly action: string;
        readonly args?: JsonValue;
}
export interface EngineContribution {
        readonly type: 'engine';
        readonly id: string;
        readonly engine: Omit<SearchEngine, 'id'>;
}
export interface ThemeContribution {
        readonly type: 'theme';
        readonly id: string;
        readonly tokens: Partial<
                Readonly<Record<'surface' | 'accent' | 'muted' | 'border', string>>
        >;
}
// Declarative slots keep markup, focus and activation under host control.
export interface UIContribution {
        readonly type: 'ui';
        readonly id: string;
        readonly slot: 'toolbar' | 'status' | 'preview';
        readonly title: string;
        readonly text: string;
        readonly action?: string;
}
export type Contribution =
        | ActionContribution
        | ProviderContribution
        | InputContribution
        | PipelineContribution
        | KeybindingContribution
        | EngineContribution
        | ThemeContribution
        | UIContribution;
export interface PluginEvent {
        readonly type:
                | 'panel:open'
                | 'panel:close'
                | 'query:change'
                | 'results:change'
                | 'action:complete';
        readonly query: string;
}
export interface PluginServices {
        readonly storage: {
                get(key: string): Promise<JsonValue>;
                set(key: string, value: JsonValue): Promise<void>;
                remove(key: string): Promise<void>;
        };
        readonly browser: {
                search(text: string): Promise<readonly BrowserItem[]>;
                open(url: string, newTab?: boolean): Promise<void>;
        };
        readSettings(): Promise<Settings>;
        fetchText(url: string): Promise<string>;
        openOptions(): Promise<void>;
}
export interface PluginContext {
        readonly signal: AbortSignal;
        readonly settings: PluginPreferences['settings'];
        readonly services: PluginServices;
        register(contribution: Contribution): Disposable;
        onEvent(listener: (event: PluginEvent) => void): Disposable;
        onDispose(dispose: Disposable): void;
        // Actions can be composed within a plugin; cross-plugin execution is not implicit.
        execute(
                action: string,
                args: JsonValue,
                invocation?: Invocation,
        ): Promise<ActionResult | void>;
        log(message: string): void;
}
export interface PluginDefinition {
        readonly manifest: PluginManifest;
        activate(context: PluginContext): Promise<void> | void;
}
export function definePlugin(plugin: PluginDefinition): PluginDefinition {
        return plugin;
}
export type {
        PaletteResult,
        OpenResult,
        EngineResult,
        ActionSearchResult,
} from '../shared/results';
export type { SearchEngine, Settings } from '../shared/settings';
