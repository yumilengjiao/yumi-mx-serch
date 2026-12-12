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
                                          id: 'yumi-mx-search@example.com',
                                          strict_min_version: '128.0',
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
