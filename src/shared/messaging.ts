import { extension } from './extension-api';
import type { BrowserItem } from './search';
import { isRecord, parseSettings, type Settings } from './settings';
import { parseJson } from '../plugins/validation';
import type { JsonValue } from '../plugins/api';

export type Request =
        | { readonly type: 'plugins:get' }
        | {
                  readonly type: 'plugins:save';
                  readonly pluginId: string;
                  readonly preferences: JsonValue;
          }
        | {
                  readonly type: 'plugins:service';
                  readonly pluginId: string;
                  readonly operation: string;
                  readonly args: JsonValue;
          }
        | { readonly type: 'settings:get' }
        | { readonly type: 'settings:save'; readonly settings: Settings }
        | { readonly type: 'search'; readonly text: string }
        | {
                  readonly type: 'open';
                  readonly url: string;
                  readonly tabId?: number;
                  readonly newTab: boolean;
                  readonly reuseExisting: boolean;
          }
        | { readonly type: 'options:open' }
        | { readonly type: 'popup:close' };
export interface SearchResponse {
        readonly items: readonly BrowserItem[];
        readonly warnings: readonly string[];
}
export type Response =
        | { readonly ok: true; readonly data: unknown }
        | { readonly ok: false; readonly error: string };

export function parseRequest(value: unknown): Request {
        if (!isRecord(value)) throw new Error('无效请求');
        if (value.type === 'plugins:get') return { type: value.type };
        if (value.type === 'plugins:save' && typeof value.pluginId === 'string')
                return {
                        type: value.type,
                        pluginId: value.pluginId,
                        preferences: parseJson(value.preferences),
                };
        if (
                value.type === 'plugins:service' &&
                typeof value.pluginId === 'string' &&
                typeof value.operation === 'string'
        )
                return {
                        type: value.type,
                        pluginId: value.pluginId,
                        operation: value.operation,
                        args: parseJson(value.args),
                };
        if (
                value.type === 'settings:get' ||
                value.type === 'options:open' ||
                value.type === 'popup:close'
        )
                return { type: value.type };
        if (value.type === 'settings:save')
                return { type: value.type, settings: parseSettings(value.settings) };
        if (value.type === 'search' && typeof value.text === 'string' && value.text.length <= 2048)
                return { type: value.type, text: value.text };
        if (
                value.type === 'open' &&
                typeof value.url === 'string' &&
                typeof value.newTab === 'boolean' &&
                typeof value.reuseExisting === 'boolean' &&
                (value.tabId === undefined ||
                        (typeof value.tabId === 'number' &&
                                Number.isSafeInteger(value.tabId) &&
                                value.tabId >= 0))
        ) {
                return {
                        type: value.type,
                        url: value.url,
                        newTab: value.newTab,
                        reuseExisting: value.reuseExisting,
                        ...(value.tabId === undefined ? {} : { tabId: value.tabId }),
                };
        }
        throw new Error('无效请求');
}

export async function sendRequest(request: Request): Promise<unknown> {
        const response: unknown = await extension.runtime.sendMessage(request);
        if (!isRecord(response) || typeof response.ok !== 'boolean')
                throw new Error('扩展未响应，请重新加载扩展和网页。');
        if (!response.ok)
                throw new Error(
                        typeof response.error === 'string' ? response.error : '扩展请求失败',
                );
        return response.data;
}

export function parseSearchResponse(value: unknown): SearchResponse {
        if (
                !isRecord(value) ||
                !Array.isArray(value.items) ||
                !Array.isArray(value.warnings) ||
                !value.warnings.every((warning: unknown) => typeof warning === 'string')
        )
                throw new Error('搜索响应格式无效');
        const items: BrowserItem[] = [];
        for (const item of value.items) {
                if (
                        !isRecord(item) ||
                        typeof item.id !== 'string' ||
                        typeof item.title !== 'string' ||
                        typeof item.url !== 'string' ||
                        !['tabs', 'bookmarks', 'history'].includes(String(item.source))
                )
                        throw new Error('搜索条目格式无效');
                const source = item.source;
                if (source !== 'tabs' && source !== 'bookmarks' && source !== 'history')
                        throw new Error('未知搜索来源');
                if (item.tabId !== undefined && typeof item.tabId !== 'number')
                        throw new Error('标签页 ID 无效');
                items.push({
                        id: item.id,
                        title: item.title,
                        url: item.url,
                        source,
                        ...(typeof item.tabId === 'number' ? { tabId: item.tabId } : {}),
                });
        }
        return { items, warnings: value.warnings };
}

export { getErrorMessage } from './errors';
