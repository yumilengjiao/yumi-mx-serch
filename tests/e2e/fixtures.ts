import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, test as base, type BrowserContext, type Worker } from '@playwright/test';

import { isRecord } from '../../src/shared/settings';

interface ExtensionFixture {
        readonly allowFixtureInjection: boolean;
        readonly context: BrowserContext;
        readonly extensionId: string;
        readonly worker: Worker;
}
export const test = base.extend<ExtensionFixture>({
        allowFixtureInjection: [false, { option: true }],
        context: async ({ browserName, allowFixtureInjection }, use) => {
                if (browserName !== 'chromium') throw new Error('此测试夹具仅支持 Chromium 扩展');
                const temporary = await mkdtemp(join(tmpdir(), 'yumi-mx-e2e-'));
                const profile = join(temporary, 'profile');
                const extensionPath = allowFixtureInjection
                        ? join(temporary, 'extension')
                        : resolve('dist/chromium');
                if (allowFixtureInjection) {
                        await cp(
                                resolve('dist/chromium'),
                                extensionPath,
                                { recursive: true }
                        );
                        const manifestPath = join(extensionPath, 'manifest.json');
                        const manifest: unknown = JSON.parse(await readFile(manifestPath, 'utf8'));
                        if (!isRecord(manifest)) throw new Error('构建 manifest 无效');
                        await writeFile(
                                manifestPath,
                                JSON.stringify({
                                        ...manifest,
                                        host_permissions: ['https://local.yumi.test/*'],
                                }),
                        );
                }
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
                        await rm(temporary, { recursive: true, force: true });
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
