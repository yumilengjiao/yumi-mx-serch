import { createServer } from 'node:http';
import { defaultSettings } from '../../src/shared/settings';
import { test, expect } from './fixtures';

test.use({ allowFixtureInjection: true });

test('选择引擎后 Enter 新建搜索标签页并保留原页面', async ({ page, context, worker }) => {
        const server = createServer((_request, response) => {
                response.setHeader('Content-Type', 'text/html');
                response.end('<!doctype html><title>Search result</title>');
        });
        await new Promise<void>((resolve) => server.listen(
                0,
                '127.0.0.1',
                resolve
        ));
        const address = server.address();
        if (!address || typeof address === 'string') throw new Error('测试服务器未启动');
        const searchUrl = `http://127.0.0.1:${address.port}/search?q=`;
        try {
                await worker.evaluate(
                        async ({ settings, template }) => {
                                await chrome.storage.local.set({
                                        settings: {
                                                ...settings,
                                                engines: settings.engines.map((engine) =>
                                                        engine.id === 'bing'
                                                                ? { ...engine, template }
                                                                : engine,
                                                ),
                                        },
                                });
                        },
                        { settings: defaultSettings, template: `${searchUrl}{query}` },
                );
                const originalUrl = 'https://local.yumi.test/';
                await page.route(`${originalUrl}**`, (route) =>
                        route.fulfill({
                                body: '<!doctype html><title>Original page</title>',
                                contentType: 'text/html',
                        }),
                );
                await page.goto(originalUrl);
                await worker.evaluate(async () => {
                        const [tab] = await chrome.tabs.query({ url: 'https://local.yumi.test/*' });
                        if (tab?.id === undefined) throw new Error('测试标签页不存在');
                        await chrome.scripting.executeScript({
                                target: { tabId: tab.id },
                                files: ['src/content.js'],
                        });
                });
                const input = page.getByRole('combobox');
                await input.fill('@');
                await expect(page.getByRole('option')).toHaveCount(5);
                await input.press('Control+n');
                await expect(page.getByRole('option', { name: /Bing/ })).toHaveAttribute(
                        'aria-selected',
                        'true',
                );
                await input.press('Space');
                await expect(input).toHaveValue('@b ');
                await expect(page.getByRole('option')).toHaveCount(0);
                await input.pressSequentially('react');
                await expect(page.getByRole('option')).toContainText('使用 Bing 搜索');
                const opened = context.waitForEvent('page');
                await input.press('Enter');
                const result = await opened;
                await expect(result).toHaveURL(`${searchUrl}react`);
                await expect(page).toHaveURL(originalUrl);
        } finally {
                await new Promise<void>((resolve, reject) =>
                        server.close((error) => (error ? reject(error) : resolve())),
                );
        }
});

for (const key of ['Tab', 'Enter']) {
        test(`引擎候选支持 ${key} 确认且不会发起空搜索`, async ({ page, context, extensionId }) => {
                await page.goto(`chrome-extension://${extensionId}/index.html`);
                const originalPages = context.pages();
                const input = page.getByRole('combobox');
                await input.fill('@github');
                await expect(page.getByRole('option')).toHaveCount(1);
                await input.press(key);
                await expect(input).toHaveValue('@gh ');
                await expect(input).toBeFocused();
                await input.press('Enter');
                await expect(input).toHaveValue('@gh ');
                await expect(page.getByRole('option')).toHaveCount(0);
                expect(context.pages()).toEqual(originalPages);
        });
}

test('点击引擎候选后可删除前缀重新选择', async ({ page, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/index.html`);
        const input = page.getByRole('combobox');
        await input.fill('@百度');
        await page.getByRole('option', { name: /百度/ }).click();
        await expect(input).toHaveValue('@bd ');
        await expect(input).toBeFocused();
        await input.press('Backspace');
        await expect(page.getByRole('option', { name: /百度/ })).toBeVisible();
        await input.fill('@不存在');
        await expect(page.getByText('没有匹配的搜索引擎')).toBeVisible();
        await expect(page.getByRole('option')).toHaveCount(0);
});
