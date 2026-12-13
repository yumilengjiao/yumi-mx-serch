import type {
        ActionResult,
        Contribution,
        Disposable,
        Invocation,
        JsonValue,
        PluginConfiguration,
        PluginDefinition,
        PluginEvent,
        PluginServices,
} from './api';
import { normalizeKey, parseJson, parseManifest, validateContribution } from './validation';
import { runTask } from './tasks';
import { getErrorMessage } from '../shared/errors';

export interface OwnedContribution {
        readonly pluginId: string;
        readonly value: Contribution;
}
interface PluginScope {
        readonly controller: AbortController;
        readonly cleanups: Disposable[];
        readonly listeners: Set<(event: PluginEvent) => void>;
}
export class PluginRuntime {
        readonly #scopes = new Map<string, PluginScope>();
        readonly #entries = new Map<string, OwnedContribution>();
        readonly #diagnostics: string[] = [];
        readonly #subscribers = new Set<() => void>();
        #revision = 0;
        #isDisposed = false;
        readonly subscribe = (listener: () => void): Disposable => {
                this.#subscribers.add(listener);
                return () => {
                        this.#subscribers.delete(listener);
                };
        };
        readonly getRevision = (): number => this.#revision;
        #changed(): void {
                this.#revision++;
                for (const listener of this.#subscribers) listener();
        }
        get contributions(): readonly OwnedContribution[] {
                return [...this.#entries.values()];
        }
        get diagnostics(): readonly string[] {
                return [...this.#diagnostics];
        }
        report(pluginId: string, error: unknown): void {
                this.#diagnostics.push(`${pluginId}: ${getErrorMessage(error)}`);
                if (this.#diagnostics.length > 30) this.#diagnostics.shift();
        }
        async start(
                definitions: readonly PluginDefinition[],
                configuration: PluginConfiguration,
                services: (pluginId: string, signal: AbortSignal) => PluginServices,
        ): Promise<void> {
                for (const definition of definitions) {
                        if (this.#isDisposed) return;
                        const id = definition.manifest.id;
                        if (!configuration[id]?.enabled) continue;
                        if (this.#scopes.has(id)) {
                                this.report(id, new Error('重复插件 ID'));
                                continue;
                        }
                        const scope: PluginScope = {
                                controller: new AbortController(),
                                cleanups: [],
                                listeners: new Set(),
                        };
                        this.#scopes.set(id, scope);
                        try {
                                parseManifest(definition.manifest);
                                await runTask(
                                        async () =>
                                                definition.activate({
                                                        signal: scope.controller.signal,
                                                        settings: configuration[id]?.settings ?? {},
                                                        services: services(
                                                                id,
                                                                scope.controller.signal,
                                                        ),
                                                        register: (contribution) => {
                                                                scope.controller.signal.throwIfAborted();
                                                                return this.#register(
                                                                        id,
                                                                        contribution,
                                                                );
                                                        },
                                                        onEvent: (listener) => {
                                                                scope.controller.signal.throwIfAborted();
                                                                scope.listeners.add(listener);
                                                                return () => {
                                                                        scope.listeners.delete(
                                                                                listener,
                                                                        );
                                                                };
                                                        },
                                                        onDispose: (dispose) => {
                                                                if (scope.controller.signal.aborted)
                                                                        dispose();
                                                                else scope.cleanups.push(dispose);
                                                        },
                                                        execute: (action, args) => {
                                                                scope.controller.signal.throwIfAborted();
                                                                return this.execute({
                                                                        pluginId: id,
                                                                        action,
                                                                        args,
                                                                        query: '',
                                                                        signal: scope.controller
                                                                                .signal,
                                                                });
                                                        },
                                                        log: (message) =>
                                                                this.report(id, new Error(message)),
                                                }),
                                        [scope.controller.signal],
                                );
                        } catch (error) {
                                this.report(id, error);
                                this.disable(id);
                        }
                }
        }
        #register(pluginId: string, value: Contribution): Disposable {
                const scope = this.#scopes.get(pluginId);
                if (!scope || scope.controller.signal.aborted) throw new Error('插件已停用');
                validateContribution(value);
                const key = `${pluginId}/${value.type}/${value.id}`;
                if (this.#entries.has(key)) throw new Error(`重复贡献 ${value.id}`);
                if (
                        value.type === 'keybinding' &&
                        this.contributions.some(
                                (entry) =>
                                        entry.value.type === 'keybinding' &&
                                        normalizeKey(entry.value.key) === normalizeKey(value.key),
                        )
                )
                        throw new Error(`快捷键冲突 ${value.key}`);
                if (
                        value.type === 'engine' &&
                        this.contributions.some(
                                (entry) =>
                                        entry.value.type === 'engine' &&
                                        entry.value.engine.keyword === value.engine.keyword,
                        )
                )
                        throw new Error('插件引擎关键字冲突');
                const entry = { pluginId, value };
                this.#entries.set(key, entry);
                this.#changed();
                return () => {
                        if (this.#entries.get(key) !== entry) return;
                        this.#entries.delete(key);
                        this.#changed();
                };
        }
        async execute(
                request: Invocation & {
                        readonly pluginId: string;
                        readonly action: string;
                        readonly args: JsonValue;
                },
        ): Promise<ActionResult | void> {
                const entry = this.#entries.get(`${request.pluginId}/action/${request.action}`);
                const scope = this.#scopes.get(request.pluginId);
                if (!scope || entry?.value.type !== 'action')
                        throw new Error('插件动作不存在或已停用');
                const action = entry.value;
                const result = await runTask(
                        (signal) =>
                                action.execute(parseJson(request.args), {
                                        query: request.query,
                                        signal,
                                }),
                        [request.signal, scope.controller.signal],
                );
                if (
                        result &&
                        ((result.query !== undefined &&
                                (typeof result.query !== 'string' || result.query.length > 2048)) ||
                                (result.message !== undefined &&
                                        typeof result.message !== 'string') ||
                                (result.close !== undefined && typeof result.close !== 'boolean'))
                )
                        throw new Error('插件动作返回值无效');
                this.emit({ type: 'action:complete', query: request.query });
                return result;
        }
        async invoke<T>(
                entry: OwnedContribution,
                task: (signal: AbortSignal) => Promise<T> | T,
                signal: AbortSignal,
        ): Promise<T> {
                const scope = this.#scopes.get(entry.pluginId);
                if (!scope) throw new Error('插件已停用');
                return runTask(task, [signal, scope.controller.signal]);
        }
        emit(event: PluginEvent): void {
                for (const [id, scope] of this.#scopes) {
                        for (const listener of scope.listeners) {
                                try {
                                        listener(event);
                                } catch (error) {
                                        this.report(id, error);
                                }
                        }
                }
        }
        disable(pluginId: string): void {
                const scope = this.#scopes.get(pluginId);
                if (!scope) return;
                scope.controller.abort();
                for (const [key, entry] of this.#entries)
                        if (entry.pluginId === pluginId) this.#entries.delete(key);
                scope.listeners.clear();
                for (const cleanup of scope.cleanups.toReversed()) {
                        try {
                                cleanup();
                        } catch (error) {
                                this.report(pluginId, error);
                        }
                }
                this.#scopes.delete(pluginId);
                this.#changed();
        }
        dispose(): void {
                this.#isDisposed = true;
                for (const id of this.#scopes.keys()) this.disable(id);
        }
}
