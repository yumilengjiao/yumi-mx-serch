import { describe, expect, it } from 'vitest';
import { recoverConfiguration } from './configuration';
import type { PluginManifest } from './api';

const manifest: PluginManifest = {
        id: 'example',
        name: 'Example',
        description: '',
        version: '1.0.0',
        apiVersion: 1,
        capabilities: [],
        settings: [{ id: 'label', label: 'Label', type: 'text', default: 'default' }],
};
describe('插件配置恢复', () => {
        it('损坏配置只停用对应插件，不改写原数据', () => {
                const input = {
                        example: { enabled: true, settings: { label: 42 } },
                        healthy: { enabled: true, settings: { label: 'valid' } },
                };
                const snapshot = recoverConfiguration(input, [
                        manifest,
                        { ...manifest, id: 'healthy' },
                ]);
                expect(snapshot.configuration).toEqual({
                        example: { enabled: false, settings: { label: 'default' } },
                        healthy: { enabled: true, settings: { label: 'valid' } },
                });
                expect(snapshot.issues).toEqual(['Example：配置项 Label 无效，已安全停用']);
                expect(input.example.settings.label).toBe(42);
        });
        it('根配置损坏提供可保存的安全默认值和恢复提示', () => {
                const snapshot = recoverConfiguration('broken', [manifest]);
                expect(snapshot.configuration.example).toEqual({
                        enabled: false,
                        settings: { label: 'default' },
                });
                expect(snapshot.issues).toHaveLength(1);
        });
});
