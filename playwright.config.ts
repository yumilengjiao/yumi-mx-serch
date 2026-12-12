import { defineConfig } from '@playwright/test';

export default defineConfig({
        testDir: './tests/e2e',
        fullyParallel: true,
        workers: 2,
        retries: process.env.CI ? 1 : 0,
        forbidOnly: !!process.env.CI,
        use: {
                locale: 'zh-CN',
                timezoneId: 'UTC',
                reducedMotion: 'reduce',
                trace: 'retain-on-failure',
                screenshot: 'only-on-failure',
        },
});
