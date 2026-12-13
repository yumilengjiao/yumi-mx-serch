import type { JsonValue } from '../shared/json';
import { parseJson } from './validation';

export interface StorageAdapter {
        getAll(): Promise<Record<string, unknown>>;
        set(key: string, value: JsonValue): Promise<void>;
        remove(key: string): Promise<void>;
}
const encoder = new TextEncoder();
const maxItemBytes = 65_536;
const maxPluginBytes = 1_048_576;
const maxKeys = 100;

export class PluginStorage {
        readonly #adapter: StorageAdapter;
        readonly #queues = new Map<string, Promise<void>>();
        constructor(adapter: StorageAdapter) {
                this.#adapter = adapter;
        }
        #key(pluginId: string, key: string): string {
                if (!/^[a-z][a-z0-9-]{0,63}$/u.test(pluginId) || !/^[\w-]{1,80}$/u.test(key))
                        throw new Error('存储键无效');
                return `plugin:${pluginId}:${key}`;
        }
        async get(pluginId: string, key: string): Promise<JsonValue> {
                const fullKey = this.#key(pluginId, key);
                await this.#queues.get(pluginId);
                return parseJson((await this.#adapter.getAll())[fullKey] ?? null);
        }
        #enqueue(pluginId: string, operation: () => Promise<void>): Promise<void> {
                const task = (this.#queues.get(pluginId) ?? Promise.resolve()).then(operation);
                const settled = task.catch(() => undefined);
                this.#queues.set(pluginId, settled);
                void settled.then(() => {
                        if (this.#queues.get(pluginId) === settled) this.#queues.delete(pluginId);
                });
                return task;
        }
        set(
                pluginId: string,
                key: string,
                input: JsonValue
        ): Promise<void> {
                const fullKey = this.#key(pluginId, key);
                const value = parseJson(input);
                if (encoder.encode(JSON.stringify(value)).byteLength > maxItemBytes)
                        return Promise.reject(new Error('单项插件数据超过 64 KiB'));
                return this.#enqueue(pluginId, async () => {
                        const stored = await this.#adapter.getAll();
                        const entries = Object.entries(stored).filter(
                                ([name]) =>
                                        name.startsWith(`plugin:${pluginId}:`) && name !== fullKey,
                        );
                        entries.push([fullKey, value]);
                        if (entries.length > maxKeys) throw new Error('插件存储最多 100 个键');
                        const bytes = entries.reduce(
                                (total, [name, item]) =>
                                        total +
                                        encoder.encode(name + JSON.stringify(item)).byteLength,
                                0,
                        );
                        if (bytes > maxPluginBytes) throw new Error('插件存储超过 1 MiB');
                        await this.#adapter.set(fullKey, value);
                });
        }
        remove(pluginId: string, key: string): Promise<void> {
                const fullKey = this.#key(pluginId, key);
                return this.#enqueue(pluginId, () => this.#adapter.remove(fullKey));
        }
}
