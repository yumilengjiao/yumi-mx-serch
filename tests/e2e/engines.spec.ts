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
                await input.press('Alt+n');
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

test('当前标签页偏好持久化，点击与回车遵循设置，Alt+Enter 可临时新建', async ({
        page,
        worker,
        context,
        extensionId,
}) => {
        const original = 'https://local.yumi.test/original';
        const target = 'https://local.yumi.test/find?q=';
        await worker.evaluate(async (settings) => chrome.storage.local.set({ settings }), {
                ...defaultSettings,
                engines: defaultSettings.engines.map((engine) => ({
                        ...engine,
                        template: `${target}{query}`,
                })),
        });
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        const choice = page.getByRole('combobox', { name: '网络搜索结果' });
        await expect(choice).toHaveValue('new');
        await choice.selectOption('current');
        await page.getByRole('checkbox', { name: /网址、书签/ }).check();
        await page.getByRole('button', { name: '保存设置', exact: true }).click();
        await expect(page.getByText('设置已保存。')).toBeVisible();
        await page.reload();
        await expect(choice).toHaveValue('current');
        await context.route('https://local.yumi.test/**', (route) =>
                route.fulfill({ body: '<title>Local</title>', contentType: 'text/html' }),
        );
        const pages = context.pages();
        for (const method of ['click', 'Enter', 'Alt+Enter']) {
                await page.goto(original);
                await worker.evaluate(async () => {
                        const [tab] = await chrome.tabs.query({
                                url: 'https://local.yumi.test/original',
                        });
                        if (tab?.id === undefined) throw new Error('测试标签页不存在');
                        await chrome.scripting.executeScript({
                                target: { tabId: tab.id },
                                files: ['src/content.js'],
                        });
                });
                const input = page.getByRole('combobox');
                await input.fill(method === 'click' ? 'sample' : '@gh sample');
                const option = page.getByRole('option', { name: /使用 .* 搜索/ });
                await expect(option).toBeVisible();
                await expect(page.getByText(/当前标签页搜索/)).toBeVisible();
                if (method === 'Alt+Enter') {
                        const opened = context.waitForEvent('page');
                        await input.press(method);
                        await expect(await opened).toHaveURL(`${target}sample`);
                        await expect(page).toHaveURL(original);
                } else {
                        if (method === 'click') await option.click();
                        else await input.press(method);
                        await expect(page).toHaveURL(`${target}sample`);
                        expect(context.pages()).toEqual(pages);
                }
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
