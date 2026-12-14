import { crx } from '@crxjs/vite-plugin';
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import manifest from './src/manifest.json' with { type: 'json' };

export default defineConfig(({ mode, command }) => {
        const isFirefox = mode === 'firefox';
        const { $schema, minimum_chrome_version, ...sharedManifest } = manifest;
        const targetManifest = isFirefox
                ? {
                          ...sharedManifest,
                          background: { scripts: ['src/background.ts'], type: 'module' },
                          browser_specific_settings: {
                                  gecko: {
                                          id: 'yumi-mx-search@github.com',
                                          strict_min_version: '140.0',
                                          data_collection_permissions: {
                                                  required: ['searchTerms' as const],
                                          },
                                  },
                          },
                  }
                : { ...sharedManifest, $schema, minimum_chrome_version };
        return {
                define: {
                        'process.env.NODE_ENV': JSON.stringify(
                                command === 'build' ? 'production' : 'development',
                        ),
                },
                plugins: [
                        react(),
                        babel({ presets: [reactCompilerPreset()] }),
                        crx({
                                manifest: targetManifest,
                                browser: isFirefox ? 'firefox' : 'chrome',
                        }),
                ],
                build: { target: 'esnext', outDir: `dist/${isFirefox ? 'firefox' : 'chromium'}` },
        };
});
