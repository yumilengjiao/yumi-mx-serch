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
import { PluginTaskError, runTask } from './tasks';
import { planActivation } from './dependencies';
import { getErrorMessage } from '../shared/errors';

export interface PluginStatus {
        readonly id: string;
        readonly state: 'disabled' | 'activating' | 'active' | 'failed' | 'blocked';
        readonly message: string;
}

export interface OwnedContribution {
        readonly pluginId: string;
        readonly value: Contribution;
}
interface PluginScope {
        readonly controller: AbortController;
        readonly cleanups: Disposable[];
        readonly listeners: Set<(event: PluginEvent) => void>;
        readonly dependencies: readonly string[];
        readonly keybindings: Readonly<Record<string, string | null>>;
}
export class PluginRuntime {
        readonly #states = new Map<string, PluginStatus>();
        readonly #scopes = new Map<string, PluginScope>();
        readonly #entries = new Map<string, OwnedContribution>();
        readonly #diagnostics: string[] = [];
        readonly #diagnosticSubscribers = new Set<() => void>();
        readonly #failures = new WeakMap<OwnedContribution, number>();
        #diagnosticRevision = 0;
        readonly subscribeDiagnostics = (listener: () => void): Disposable => {
                this.#diagnosticSubscribers.add(listener);
                return () => {
                        this.#diagnosticSubscribers.delete(listener);
                };
        };
        readonly getDiagnosticRevision = (): number => this.#diagnosticRevision;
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
        get statuses(): readonly PluginStatus[] {
                return [...this.#states.values()];
        }
        get contributions(): readonly OwnedContribution[] {
                return [...this.#entries.values()].filter(
                        (entry) => this.#states.get(entry.pluginId)?.state === 'active',
                );
        }
        get diagnostics(): readonly string[] {
                return [...this.#diagnostics];
        }
        report(pluginId: string, error: unknown): void {
                if (error instanceof PluginTaskError && error.reason === 'cancelled') return;
                this.#diagnostics.push(`${pluginId}: ${getErrorMessage(error)}`);
                if (this.#diagnostics.length > 30) this.#diagnostics.shift();
                this.#diagnosticRevision++;
                for (const listener of this.#diagnosticSubscribers) listener();
        }
        async start(
                definitions: readonly PluginDefinition[],
                configuration: PluginConfiguration,
                services: (pluginId: string, signal: AbortSignal) => PluginServices,
        ): Promise<void> {
                const plan = planActivation(definitions);
                for (const definition of definitions) {
                        const id = definition.manifest.id;
                        if (!this.#scopes.has(id))
                                this.#states.set(id, { id, state: 'disabled', message: '' });
                }
                for (const [id, message] of plan.errors) {
                        if (configuration[id]?.enabled) {
                                this.#states.set(id, { id, state: 'blocked', message });
                                this.report(id, new Error(message));
                        }
                }
                for (const definition of plan.ordered) {
                        if (this.#isDisposed) return;
                        const id = definition.manifest.id;
                        if (!configuration[id]?.enabled) continue;
                        if (this.#scopes.has(id)) {
                                this.report(id, new Error('重复插件 ID'));
                                continue;
                        }
                        const dependencies = Object.keys(definition.manifest.dependencies ?? {});
                        const unavailable = dependencies.find(
                                (dependency) => this.#states.get(dependency)?.state !== 'active',
                        );
                        if (unavailable) {
                                const message = `依赖 ${unavailable} 未启用或激活失败`;
                                this.#states.set(id, { id, state: 'blocked', message });
                                this.report(id, new Error(message));
                                continue;
                        }
                        this.#states.set(id, { id, state: 'activating', message: '' });
                        const scope: PluginScope = {
                                dependencies,
                                keybindings: configuration[id]?.keybindings ?? {},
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
                                                        execute: (
                                                                action,
                                                                args,
                                                                invocation
                                                        ) => {
                                                                scope.controller.signal.throwIfAborted();
                                                                return this.execute({
                                                                        pluginId: id,
                                                                        action,
                                                                        args,
                                                                        query:
                                                                                invocation?.query ??
                                                                                '',
                                                                        signal:
                                                                                invocation?.signal ??
                                                                                scope.controller
                                                                                        .signal,
                                                                });
                                                        },
                                                        log: (message) =>
                                                                this.report(id, new Error(message)),
                                                }),
                                        [scope.controller.signal],
                                );
                                if (
                                        this.#scopes.get(id) === scope &&
                                        !scope.controller.signal.aborted
                                ) {
                                        for (const binding of definition.manifest.keybindings ?? [])
                                                this.#register(id, binding);
                                        this.#states.set(id, { id, state: 'active', message: '' });
                                        this.#changed();
                                }
                        } catch (error) {
                                if (this.#scopes.get(id) === scope) {
                                        this.report(id, error);
                                        this.disable(id);
                                        this.#states.set(id, {
                                                id,
                                                state: 'failed',
                                                message: getErrorMessage(error),
                                        });
                                        this.#changed();
                                }
                        }
                }
        }
        #register(pluginId: string, value: Contribution): Disposable {
                const scope = this.#scopes.get(pluginId);
                if (!scope || scope.controller.signal.aborted) throw new Error('插件已停用');
                if (value.type === 'keybinding') {
                        const override = scope.keybindings[value.id];
                        if (override === null) return () => undefined;
                        if (override !== undefined) value = { ...value, key: override };
                }
                validateContribution(value);
                const key = `${pluginId}/${value.type}/${value.id}`;
                if (this.#entries.has(key)) throw new Error(`重复贡献 ${value.id}`);
                if (
                        value.type === 'keybinding' &&
                        [...this.#entries.values()].some(
                                (entry) =>
                                        entry.value.type === 'keybinding' &&
                                        normalizeKey(entry.value.key) === normalizeKey(value.key),
                        )
                )
                        throw new Error(`快捷键冲突 ${value.key}`);
                if (
                        value.type === 'engine' &&
                        [...this.#entries.values()].some(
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
                                action.execute(
                                        parseJson(
                                                action.validateArgs
                                                        ? action.validateArgs(
                                                                  parseJson(request.args),
                                                          )
                                                        : request.args,
                                        ),
                                        {
                                                query: request.query,
                                                signal,
                                        },
                                ),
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
                const key = `${entry.pluginId}/${entry.value.type}/${entry.value.id}`;
                if (!scope || this.#entries.get(key) !== entry) throw new Error('插件贡献已停用');
                try {
                        const result = await runTask(task, [signal, scope.controller.signal]);
                        this.#failures.delete(entry);
                        return result;
                } catch (error) {
                        if (!(error instanceof PluginTaskError && error.reason === 'cancelled')) {
                                const failures = (this.#failures.get(entry) ?? 0) + 1;
                                this.#failures.set(entry, failures);
                                if (failures >= 3 && this.#entries.get(key) === entry) {
                                        this.#entries.delete(key);
                                        this.report(
                                                entry.pluginId,
                                                new Error(
                                                        `${entry.value.type}/${entry.value.id} 连续失败 3 次，已暂停；重新打开面板可重试`,
                                                ),
                                        );
                                        this.#changed();
                                }
                        }
                        throw error;
                }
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
                this.#scopes.delete(pluginId);
                this.#states.set(pluginId, { id: pluginId, state: 'disabled', message: '' });
                for (const [id, dependent] of [...this.#scopes]) {
                        if (dependent.dependencies.includes(pluginId)) {
                                this.disable(id);
                                this.#states.set(id, {
                                        id,
                                        state: 'blocked',
                                        message: `依赖 ${pluginId} 已停用`,
                                });
                        }
                }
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
                this.#changed();
        }
        dispose(): void {
                this.#isDisposed = true;
                for (const id of this.#scopes.keys()) this.disable(id);
        }
}
