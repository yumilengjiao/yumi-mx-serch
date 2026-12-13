import type { PaletteResult, ActionSearchResult } from '../shared/results';
import type { Settings } from '../shared/settings';
import { isRecord, isSafeUrl } from '../shared/settings';
import { parseJson } from './validation';
import type { PluginRuntime } from './runtime';
import type { Invocation } from './api';

export function extendSettings(settings: Settings, runtime: PluginRuntime): Settings {
        const engines = [...settings.engines];
        for (const { pluginId, value } of runtime.contributions) {
                if (
                        value.type !== 'engine' ||
                        engines.some((engine) => engine.keyword === value.engine.keyword)
                )
                        continue;
                engines.push({ ...value.engine, id: `${pluginId}/${value.id}` });
        }
        return { ...settings, engines };
}
export async function transformInput(
        runtime: PluginRuntime,
        invocation: Invocation,
): Promise<string> {
        let query = invocation.query;
        for (const entry of runtime.contributions) {
                const value = entry.value;
                if (value.type !== 'input') continue;
                try {
                        const next = await runtime.invoke(
                                entry,
                                (signal) => value.transform({ query, signal }),
                                invocation.signal,
                        );
                        if (typeof next !== 'string' || next.length > 2048)
                                throw new Error('输入转换结果无效');
                        query = next;
                } catch (error) {
                        runtime.report(entry.pluginId, error);
                }
        }
        invocation.signal.throwIfAborted();
        return query;
}
export async function collectResults(
        runtime: PluginRuntime,
        base: readonly PaletteResult[],
        invocation: Invocation,
): Promise<readonly PaletteResult[]> {
        const command = invocation.query.trimStart().startsWith('>');
        let results: readonly PaletteResult[] = command ? [] : base;
        if (command) {
                const filter = invocation.query.trimStart().slice(1).trim().toLowerCase();
                results = runtime.contributions.flatMap(
                        ({ pluginId, value }): ActionSearchResult[] => {
                                if (
                                        value.type !== 'action' ||
                                        !`${pluginId}/${value.id} ${value.title}`
                                                .toLowerCase()
                                                .includes(filter)
                                )
                                        return [];
                                return [
                                        {
                                                id: `plugin:${pluginId}/action/${value.id}`,
                                                kind: 'action',
                                                pluginId,
                                                title: value.title,
                                                description: `${pluginId}/${value.id} · ${value.description}`,
                                                action: value.id,
                                                args: null,
                                        },
                                ];
                        },
                );
        } else if (!/^[@%*#]/u.test(invocation.query.trimStart())) {
                const groups = await Promise.all(
                        runtime.contributions.map(
                                async (entry): Promise<readonly ActionSearchResult[]> => {
                                        const provider = entry.value;
                                        if (provider.type !== 'provider') return [];
                                        try {
                                                const items = await runtime.invoke(
                                                        entry,
                                                        (signal) =>
                                                                provider.provide({
                                                                        ...invocation,
                                                                        signal,
                                                                }),
                                                        invocation.signal,
                                                );
                                                if (!Array.isArray(items) || items.length > 100)
                                                        throw new Error('Provider 最多返回 100 项');
                                                return items.map((item: unknown) => {
                                                        if (
                                                                !isRecord(item) ||
                                                                typeof item.id !== 'string' ||
                                                                typeof item.title !== 'string' ||
                                                                typeof item.description !==
                                                                        'string' ||
                                                                typeof item.action !== 'string' ||
                                                                !runtime.contributions.some(
                                                                        (action) =>
                                                                                action.pluginId ===
                                                                                        entry.pluginId &&
                                                                                action.value
                                                                                        .type ===
                                                                                        'action' &&
                                                                                action.value.id ===
                                                                                        item.action,
                                                                )
                                                        )
                                                                throw new Error(
                                                                        'Provider 返回结果或动作无效',
                                                                );
                                                        return {
                                                                id: `plugin:${entry.pluginId}/${provider.id}/${item.id}`,
                                                                kind: 'action',
                                                                pluginId: entry.pluginId,
                                                                title: item.title,
                                                                description: item.description,
                                                                action: item.action,
                                                                args: parseJson(item.args ?? null),
                                                        };
                                                });
                                        } catch (error) {
                                                runtime.report(entry.pluginId, error);
                                                return [];
                                        }
                                },
                        ),
                );
                results = [...groups.flat(), ...results];
        }
        for (const entry of runtime.contributions) {
                const pipeline = entry.value;
                if (pipeline.type !== 'pipeline') continue;
                try {
                        const next = await runtime.invoke(
                                entry,
                                (signal) =>
                                        pipeline.transform(structuredClone(results), {
                                                ...invocation,
                                                signal,
                                        }),
                                invocation.signal,
                        );
                        // Pipelines may reorder/filter/annotate, but may not forge navigation or actions.
                        if (!Array.isArray(next) || next.length > 200)
                                throw new Error('结果管线返回值无效');
                        results = next.map((item: unknown) => {
                                if (
                                        !isRecord(item) ||
                                        typeof item.title !== 'string' ||
                                        typeof item.description !== 'string'
                                )
                                        throw new Error('结果管线条目无效');
                                const original = results.find((result) => result.id === item.id);
                                if (!original) throw new Error('结果管线只能处理已有条目');
                                return {
                                        ...original,
                                        title: item.title,
                                        description: item.description,
                                };
                        });
                } catch (error) {
                        runtime.report(entry.pluginId, error);
                }
        }
        invocation.signal.throwIfAborted();
        const seen = new Set<string>();
        return results
                .filter((result) => {
                        if (seen.has(result.id) || ('url' in result && !isSafeUrl(result.url)))
                                return false;
                        seen.add(result.id);
                        return true;
                })
                .slice(0, 40);
}
