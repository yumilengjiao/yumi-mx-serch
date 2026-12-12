import { crx } from '@crxjs/vite-plugin';
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import manifest from './src/manifest.json' with { type: 'json' };

export default defineConfig({
        plugins: [react(), babel({ presets: [reactCompilerPreset()] }), crx({ manifest })],
        build: { target: 'esnext' },
});
