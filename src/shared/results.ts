import type { Source } from './search';
import type { JsonValue } from './json';

export interface OpenResult {
        readonly id: string;
        readonly kind: Source | 'search' | 'url';
        readonly title: string;
        readonly description: string;
        readonly url: string;
        readonly tabId?: number;
}
export interface EngineResult {
        readonly id: string;
        readonly kind: 'engine';
        readonly title: string;
        readonly description: string;
        readonly keyword: string;
}
export interface ActionSearchResult {
        readonly id: string;
        readonly kind: 'action';
        readonly title: string;
        readonly description: string;
        readonly pluginId: string;
        readonly action: string;
        readonly args: JsonValue;
}
export type PaletteResult = OpenResult | EngineResult | ActionSearchResult;
