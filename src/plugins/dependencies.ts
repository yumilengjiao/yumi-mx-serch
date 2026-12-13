import type { PluginDefinition } from './api';
import { parseManifest } from './validation';
import { getErrorMessage } from '../shared/errors';

export interface ActivationPlan {
        readonly ordered: readonly PluginDefinition[];
        readonly errors: ReadonlyMap<string, string>;
}
export function satisfiesMinimum(version: string, minimum: string): boolean {
        const actual = version.split('.').map(Number);
        const required = minimum.split('.').map(Number);
        for (let index = 0; index < 3; index++) {
                const left = actual[index] ?? 0;
                const right = required[index] ?? 0;
                if (left !== right) return left > right;
        }
        return true;
}
// Stable dependency-first ordering; invalid components do not block unrelated plugins.
export function planActivation(definitions: readonly PluginDefinition[]): ActivationPlan {
        const catalog = new Map<string, PluginDefinition>();
        const errors = new Map<string, string>();
        for (const definition of definitions) {
                const id = definition.manifest.id;
                if (catalog.has(id)) errors.set(id, '重复插件 ID');
                catalog.set(id, definition);
                try {
                        parseManifest(definition.manifest);
                } catch (error) {
                        errors.set(id, getErrorMessage(error));
                }
        }
        const ordered: PluginDefinition[] = [];
        const visiting = new Set<string>();
        const visited = new Set<string>();
        function visit(id: string): boolean {
                if (errors.has(id)) return false;
                if (visited.has(id)) return true;
                if (visiting.has(id)) {
                        errors.set(id, '插件依赖存在循环');
                        return false;
                }
                const definition = catalog.get(id);
                if (!definition) return false;
                visiting.add(id);
                for (const [dependency, minimum] of Object.entries(
                        definition.manifest.dependencies ?? {},
                )) {
                        const target = catalog.get(dependency);
                        if (
                                !target ||
                                !satisfiesMinimum(target.manifest.version, minimum) ||
                                !visit(dependency)
                        ) {
                                errors.set(id, `依赖 ${dependency} 不可用，需要版本 >= ${minimum}`);
                                break;
                        }
                }
                visiting.delete(id);
                visited.add(id);
                if (errors.has(id)) return false;
                ordered.push(definition);
                return true;
        }
        for (const id of catalog.keys()) visit(id);
        return { ordered, errors };
}
