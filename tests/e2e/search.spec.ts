import { test, expect } from './fixtures';

test('弹窗在极窄初始视口仍提供完整的内容宽度', async ({ page, extensionId }) => {
        await page.setViewportSize({ width: 32, height: 600 });
        await page.goto(`chrome-extension://${extensionId}/index.html`);
        const palette = page.getByRole('region', { name: 'Yumi 搜索面板' });
        await expect
                .poll(async () => (await palette.boundingBox())?.width ?? 0)
                .toBeGreaterThanOrEqual(750);
        await expect
                .poll(() => page.evaluate(() => document.body.scrollWidth))
                .toBeGreaterThanOrEqual(750);
        await page.setViewportSize({ width: 780, height: 600 });
        const input = page.getByRole('combobox');
        await expect(input).toHaveCSS('font-size', '18px');
        await input.fill('@');
        await expect(page.getByRole('option')).toHaveCount(5);
        await expect(page.getByRole('option').last()).toBeInViewport({ ratio: 1 });
        await expect(palette.locator('.result-copy strong').first()).toHaveCSS('font-size', '16px');
        await expect(page.getByRole('button', { name: '外观与设置', exact: true })).toBeInViewport({
                ratio: 1,
        });
        await expect(input).toBeInViewport({ ratio: 1 });
});

test('弹窗通过 Emacs 剪切恢复输入并切换引擎', async ({ page, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/index.html`);
        const input = page.getByRole('combobox');
        await expect(input).toBeFocused();
        await input.fill('gh react compiler');
        await input.press('Control+a');
        await input.press('Control+k');
        await expect(input).toHaveValue('');
        await input.press('Control+y');
        await expect(input).toHaveValue('gh react compiler');
        await expect(page.getByRole('option')).toContainText('使用 GitHub 搜索');
});

test('标签页来源显示真实标签页并切换到已打开页面', async ({
        page,
        context,
        extensionId,
        worker,
}) => {
        const target = await context.newPage();
        await target.route('https://local.yumi.test/**', (route) =>
                route.fulfill({
                        body: '<!doctype html><title>Yumi local fixture</title><h1>Local fixture</h1>',
                        contentType: 'text/html',
                }),
        );
        await target.goto('https://local.yumi.test/');
        await page.goto(`chrome-extension://${extensionId}/index.html`);
        await page.getByRole('combobox').fill('% Yumi local fixture');
        const result = page.getByRole('option', { name: /Yumi local fixture/ });
        await expect(result).toBeVisible();
        await result.click();
        await expect
                .poll(async () =>
                        worker.evaluate(
                                async () =>
                                        (
                                                await chrome.tabs.query({
                                                        active: true,
                                                        currentWindow: true,
                                                })
                                        )[0]?.url,
                        ),
                )
                .toBe('https://local.yumi.test/');
});

test.describe('网页面板', () => {
        test.use({ allowFixtureInjection: true });
        test('直接输入已打开的网址切换原标签页并保留内容，Alt+Enter 仍可新建', async ({
                context,
                worker,
                page,
        }) => {
                const url = 'https://local.yumi.test/docs?q=one#intro';
                await context.route('https://local.yumi.test/**', (route) =>
                        route.fulfill({ contentType: 'text/html', body: '<input>' }),
                );
                const target = await context.newPage();
                await target.goto(url);
                await target.getByRole('textbox').fill('未保存');
                const other = await context.newPage();
                await other.goto(url.replace('#intro', '#other'));
                await page.goto('https://local.yumi.test/original');
                const before = context.pages().length;
                for (const key of ['Enter', 'Alt+Enter']) {
                        await page.bringToFront();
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
                        await input.fill('local.yumi.test/docs?q=one#intro');
                        await expect(
                                page.getByRole('option', { name: /直接打开网址/ }),
                        ).toHaveAttribute('aria-selected', 'true');
                        if (key === 'Enter') {
                                await input.press(key);
                                await expect
                                        .poll(() =>
                                                worker.evaluate(
                                                        async () =>
                                                                (
                                                                        await chrome.tabs.query({
                                                                                active: true,
                                                                                currentWindow: true,
                                                                        })
                                                                )[0]?.url,
                                                ),
                                        )
                                        .toBe(url);
                                await expect(input).toHaveCount(0);
                                expect(context.pages()).toHaveLength(before);
                                await expect(target.getByRole('textbox')).toHaveValue('未保存');
                        } else {
                                const opened = context.waitForEvent('page');
                                await input.press(key);
                                await expect(await opened).toHaveURL(url);
                        }
                }
        });
});

test('自定义引擎保存后重载仍可搜索', async ({ page, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        await page.getByRole('button', { name: '+ 添加搜索引擎' }).click();
        const engine = page.getByRole('group', { name: '新搜索引擎', exact: true });
        await engine.getByLabel('关键字', { exact: true }).fill('docs');
        await engine
                .getByLabel('搜索地址', { exact: true })
                .fill('https://example.com/search?q={query}');
        await engine.getByLabel('名称', { exact: true }).fill('本地测试引擎');
        await page.getByRole('button', { name: '保存设置', exact: true }).click();
        await expect(page.getByRole('status').filter({ hasText: '设置已保存。' })).toBeVisible();
        await page.reload();
        await expect(
                page
                        .getByRole('group', { name: '本地测试引擎', exact: true })
                        .getByLabel('关键字', { exact: true }),
        ).toHaveValue('docs');
        await page.goto(`chrome-extension://${extensionId}/index.html`);
        await page.getByRole('combobox').fill('docs 中文');
        await expect(page.getByRole('option')).toContainText('使用 本地测试引擎 搜索');
});

test('重复关键字保存失败且保留用户输入', async ({ page, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        const engine = page.getByRole('group', { name: 'GitHub', exact: true });
        await engine.getByLabel('关键字', { exact: true }).fill('g');
        await page.getByRole('button', { name: '保存设置', exact: true }).click();
        await expect(
                page.getByRole('status').filter({ hasText: '搜索引擎的 ID 和关键字必须唯一' }),
        ).toBeVisible();
        await expect(engine.getByLabel('关键字', { exact: true })).toHaveValue('g');
});
