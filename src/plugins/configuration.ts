import type { PluginConfiguration, PluginManifest } from './api';
import { isRecord } from '../shared/settings';
import { getErrorMessage } from '../shared/errors';
import { parsePreferences, parseConfiguration } from './validation';

export interface ConfigurationSnapshot {
        readonly configuration: PluginConfiguration;
        readonly issues: readonly string[];
}
export function parseSnapshot(
        value: unknown,
        manifests: readonly PluginManifest[],
): ConfigurationSnapshot {
        if (
                !isRecord(value) ||
                !Array.isArray(value.issues) ||
                !value.issues.every((item: unknown) => typeof item === 'string')
        )
                throw new Error('插件配置响应无效');
        return {
                configuration: parseConfiguration(value.configuration, manifests),
                issues: value.issues,
        };
}

// Recover each plugin independently; persisted data is never changed while reading.
export function recoverConfiguration(
        value: unknown,
        manifests: readonly PluginManifest[],
): ConfigurationSnapshot {
        const issues: string[] = [];
        if (value !== undefined && !isRecord(value))
                issues.push('插件配置存储损坏，已安全停用；请重新保存配置');
        const configuration = Object.fromEntries(
                manifests.map((manifest) => {
                        const fallback = { enabled: false, settings: {} };
                        try {
                                return [
                                        manifest.id,
                                        parsePreferences(
                                                isRecord(value)
                                                        ? (value[manifest.id] ?? fallback)
                                                        : fallback,
                                                manifest,
                                        ),
                                ];
                        } catch (error) {
                                issues.push(
                                        `${manifest.name}：${getErrorMessage(error)}，已安全停用`,
                                );
                                return [manifest.id, parsePreferences(fallback, manifest)];
                        }
                }),
        );
        return { configuration, issues };
}
