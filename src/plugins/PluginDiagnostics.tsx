import { useSyncExternalStore, type JSX } from 'react';
import type { PluginRuntime } from './runtime';

const emptySubscribe = (): (() => void) => () => undefined;
const emptySnapshot = (): number => 0;

const labels = {
        disabled: '已停用',
        activating: '激活中',
        active: '运行中',
        failed: '激活失败',
        blocked: '依赖阻塞',
};
export function PluginDiagnostics({
        runtime,
}: {
        readonly runtime: PluginRuntime | undefined;
}): JSX.Element | null {
        useSyncExternalStore(
                runtime?.subscribeDiagnostics ?? emptySubscribe,
                runtime?.getDiagnosticRevision ?? emptySnapshot,
        );
        if (!runtime) return null;
        return (
                <details className="notice">
                        <summary>插件运行状态</summary>
                        <ul>
                                {runtime.statuses.map((status) => (
                                        <li key={status.id}>
                                                {status.id}：{labels[status.state]}
                                                {status.message && ` · ${status.message}`}
                                                {status.state === 'active' &&
                                                        ` · ${runtime.contributions.filter((entry) => entry.pluginId === status.id).length} 项贡献`}
                                        </li>
                                ))}
                        </ul>
                        {runtime.diagnostics.length > 0 && (
                                <ul aria-label="插件诊断">
                                        {runtime.diagnostics.map((message, index) => (
                                                <li key={`${index}:${message}`}>{message}</li>
                                        ))}
                                </ul>
                        )}
                </details>
        );
}
