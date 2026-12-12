import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, test as base, type BrowserContext, type Worker } from '@playwright/test';

interface ExtensionFixture {
        readonly context: BrowserContext;
        readonly extensionId: string;
        readonly worker: Worker;
}
export const test = base.extend<ExtensionFixture>({
        context: async ({ browserName }, use) => {
                if (browserName !== 'chromium') throw new Error('此测试夹具仅支持 Chromium 扩展');
                const profile = await mkdtemp(join(tmpdir(), 'yumi-mx-e2e-'));
                const extensionPath = resolve('dist/chromium');
                const context = await chromium.launchPersistentContext(profile, {
                        executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
                        headless: true,
                        args: [
                                `--disable-extensions-except=${extensionPath}`,
                                `--load-extension=${extensionPath}`,
                        ],
                        locale: 'zh-CN',
                        timezoneId: 'UTC',
                        reducedMotion: 'reduce',
                        viewport: { width: 1100, height: 850 },
                });
                try {
                        await use(context);
                } finally {
                        await context.close();
                        await rm(profile, { recursive: true, force: true });
                }
        },
        worker: async ({ context }, use) => {
                const worker =
                        context
                                .serviceWorkers()
                                .find((item) => item.url().endsWith('/service-worker-loader.js')) ??
                        (await context.waitForEvent('serviceworker', {
                                predicate: (item) =>
                                        item.url().endsWith('/service-worker-loader.js'),
                        }));
                await use(worker);
        },
        extensionId: async ({ worker }, use) => {
                await use(new URL(worker.url()).hostname);
        },
});
export { expect } from '@playwright/test';
