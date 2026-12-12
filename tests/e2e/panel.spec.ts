import { test, expect } from './fixtures';

test.use({ allowFixtureInjection: true });

test('网页注入面板并在关闭及重复注入后恢复原有焦点', async ({ page, worker }) => {
        await page.route('https://local.yumi.test/**', (route) =>
                route.fulfill({
                        body: '<!doctype html><meta charset="utf-8"><title>面板测试</title><label>原网页输入<input aria-label="原网页输入"></label>',
                        contentType: 'text/html',
                }),
        );
        await page.goto('https://local.yumi.test/');
        const originalInput = page.getByRole('textbox', { name: '原网页输入' });
        await originalInput.focus();
        async function inject() {
                await worker.evaluate(async () => {
                        const [tab] = await chrome.tabs.query({ url: 'https://local.yumi.test/*' });
                        if (tab?.id === undefined) throw new Error('测试标签页不存在');
                        await chrome.scripting.executeScript({
                                target: { tabId: tab.id },
                                files: ['src/content.js'],
                        });
                });
        }
        await inject();
        const search = page.getByRole('combobox');
        await expect(search).toBeFocused();
        await search.fill('gh react');
        await expect(page.getByRole('option')).toContainText('使用 GitHub 搜索');
        await search.press('Control+g');
        await expect(search).toHaveCount(0);
        await expect(originalInput).toBeFocused();
        await inject();
        await expect(search).toBeFocused();
        await inject();
        await expect(search).toHaveCount(0);
        await expect(originalInput).toBeFocused();
});
