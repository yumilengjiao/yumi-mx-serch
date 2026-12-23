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
        const manage = page.getByRole('button', { name: '管理搜索引擎', exact: true });
        const dialog = page.getByRole('dialog', { name: '管理搜索引擎' });
        await expect(dialog).toBeHidden();
        await expect(page.getByRole('textbox', { name: '搜索地址', exact: true })).toHaveCount(0);
        const preference = page.getByRole('checkbox', { name: /直接访问网址/ });
        await expect(preference).toBeChecked();
        await preference.uncheck();
        await manage.click();
        await dialog.getByRole('button', { name: '+ 添加搜索引擎' }).click();
        const engine = dialog.getByRole('group', { name: '新搜索引擎', exact: true });
        await engine.getByLabel('关键字', { exact: true }).fill('docs');
        await engine
                .getByLabel('搜索地址', { exact: true })
                .fill('https://example.com/search?q={query}');
        await engine.getByLabel('名称', { exact: true }).fill('本地测试引擎');
        await dialog.getByRole('button', { name: '保存搜索引擎', exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(manage).toBeFocused();
        await expect(preference).not.toBeChecked();
        await page.reload();
        await expect(preference).toBeChecked();
        await manage.click();
        await expect(
                dialog
                        .getByRole('group', { name: '本地测试引擎', exact: true })
                        .getByLabel('关键字', { exact: true }),
        ).toHaveValue('docs');
        await page.goto(`chrome-extension://${extensionId}/index.html`);
        await page.getByRole('combobox').fill('docs 中文');
        await expect(page.getByRole('option')).toContainText('使用 本地测试引擎 搜索');
});

test('在弹窗里切换默认引擎、删除引擎并恢复默认配置', async ({ page, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        const manage = page.getByRole('button', { name: '管理搜索引擎' });
        const dialog = page.getByRole('dialog', { name: '管理搜索引擎' });
        const github = dialog.getByRole('group', { name: 'GitHub', exact: true });
        const save = dialog.getByRole('button', { name: '保存搜索引擎' });
        await manage.click();
        await github.getByRole('button', { name: '设为默认' }).click();
        await dialog.getByRole('button', { name: '删除 Bing' }).click();
        await save.click();
        await expect(dialog).toBeHidden();
        await manage.click();
        await expect(github.getByRole('button', { name: '默认引擎', pressed: true })).toBeVisible();
        await expect(dialog.getByRole('group', { name: 'Bing', exact: true })).toHaveCount(0);
        await dialog.getByRole('button', { name: '恢复默认引擎' }).click();
        await save.click();
        await expect(dialog).toBeHidden();
        await manage.click();
        await expect(dialog.getByRole('group', { name: 'Bing', exact: true })).toBeVisible();
        const google = dialog.getByRole('group', { name: 'Google', exact: true });
        await expect(google.getByRole('button', { name: '默认引擎', pressed: true })).toBeVisible();
});

test('重复关键字保存失败且保留用户输入', async ({ page, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        const manage = page.getByRole('button', { name: '管理搜索引擎', exact: true });
        await manage.click();
        const dialog = page.getByRole('dialog', { name: '管理搜索引擎' });
        const keyword = dialog
                .getByRole('group', { name: 'GitHub', exact: true })
                .getByLabel('关键字', { exact: true });
        await keyword.fill('g');
        await dialog.getByRole('button', { name: '保存搜索引擎', exact: true }).click();
        await expect(dialog.getByRole('alert')).toContainText('搜索引擎的 ID 和关键字必须唯一');
        await expect(keyword).toHaveValue('g');
        await keyword.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(manage).toBeFocused();
        await manage.click();
        await expect(keyword).toHaveValue('gh');
        await expect(dialog.getByRole('alert')).toHaveCount(0);
});
