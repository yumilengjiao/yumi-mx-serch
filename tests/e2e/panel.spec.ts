import { test, expect } from './fixtures';

test.use({ allowFixtureInjection: true });

test('面板隔离所有键盘事件并保留输入、Tab 和按钮操作', async ({ page, worker }) => {
        await page.route('https://local.yumi.test/**', (route) =>
                route.fulfill({
                        body: '<!doctype html><meta charset="utf-8"><title>按键隔离测试</title><input aria-label="原网页输入">',
                        contentType: 'text/html',
                }),
        );
        await page.goto('https://local.yumi.test/');
        await page.evaluate(() => {
                for (const type of ['keydown', 'keypress', 'keyup']) {
                        document.addEventListener(
                                type,
                                () => {
                                        document.body.dataset.pageKeys = `${document.body.dataset.pageKeys ?? ''}${type};`;
                                },
                                { capture: true },
                        );
                }
        });
        const original = page.getByRole('textbox', { name: '原网页输入' });
        await original.focus();
        await worker.evaluate(async () => {
                const [tab] = await chrome.tabs.query({ url: 'https://local.yumi.test/*' });
                if (tab?.id === undefined) throw new Error('测试标签页不存在');
                await chrome.scripting.executeScript({
                        target: { tabId: tab.id },
                        files: ['src/content.js'],
                });
        });
        const input = page.getByRole('combobox');
        await expect(input).toBeFocused();
        await input.pressSequentially('hello');
        await input.press('Control+Alt+j');
        await input.press('Shift+ArrowLeft');
        await input.press('Backspace');
        await expect(input).toHaveValue('hell');
        await input.press('Tab');
        const close = page.getByRole('button', { name: '关闭搜索' });
        await expect(close).toBeFocused();
        await close.press('Shift+Tab');
        await expect(input).toBeFocused();
        await expect.poll(() => page.evaluate(() => document.body.dataset.pageKeys ?? '')).toBe('');
        await input.press('Tab');
        await close.press('Enter');
        await expect(input).toHaveCount(0);
        await expect(original).toBeFocused();
        await page.evaluate(() => {
                document.body.dataset.pageKeys = '';
        });
        await original.press('x');
        await expect(original).toHaveValue('x');
        await expect
                .poll(() => page.evaluate(() => document.body.dataset.pageKeys))
                .toBe('keydown;keypress;keyup;');
});

test('面板优先于网页快捷键捕获选择和编辑命令，关闭后恢复网页处理', async ({ page, worker }) => {
        await page.route('https://local.yumi.test/**', (route) =>
                route.fulfill({
                        body: '<!doctype html><meta charset="utf-8"><title>按键测试</title><input aria-label="原网页输入">',
                        contentType: 'text/html',
                }),
        );
        await page.goto('https://local.yumi.test/');
        await page.evaluate(() => {
                document.addEventListener(
                        'keydown',
                        (event) => {
                                if (
                                        (event.altKey && ['n', 'p'].includes(event.key)) ||
                                        (event.ctrlKey && ['k', 'g'].includes(event.key))
                                ) {
                                        document.body.dataset.pageShortcut = event.key;
                                        event.preventDefault();
                                        event.stopImmediatePropagation();
                                }
                        },
                        { capture: true },
                );
        });
        const original = page.getByRole('textbox', { name: '原网页输入' });
        await original.focus();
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
        await input.press('Alt+p');
        await expect(page.getByRole('option', { name: /Google/ })).toHaveAttribute(
                'aria-selected',
                'true',
        );
        await input.fill('react');
        await input.press('Home');
        await input.press('Control+k');
        await expect(input).toHaveValue('');
        await expect
                .poll(() => page.evaluate(() => document.body.dataset.pageShortcut ?? ''))
                .toBe('');
        await input.press('Control+g');
        await expect(input).toHaveCount(0);
        await expect(original).toBeFocused();
        await original.press('Alt+n');
        await expect.poll(() => page.evaluate(() => document.body.dataset.pageShortcut)).toBe('n');
});

test('网页面板在窄屏保持可用并实时同步纯色外观', async ({ page, worker, context, extensionId }) => {
        await page.setViewportSize({ width: 360, height: 700 });
        await page.route('https://local.yumi.test/**', (route) =>
                route.fulfill({
                        body: '<!doctype html><title>外观测试</title>',
                        contentType: 'text/html',
                }),
        );
        await page.goto('https://local.yumi.test/');
        await worker.evaluate(async () => {
                const [tab] = await chrome.tabs.query({ url: 'https://local.yumi.test/*' });
                if (tab?.id === undefined) throw new Error('测试标签页不存在');
                await chrome.scripting.executeScript({
                        target: { tabId: tab.id },
                        files: ['src/content.js'],
                });
        });
        const panel = page.getByRole('region', { name: 'Yumi 搜索面板' });
        await expect(panel).toBeInViewport();
        const options = await context.newPage();
        await options.goto(`chrome-extension://${extensionId}/options.html`);
        await options.getByRole('radio', { name: /纯色/ }).check();
        await options.getByRole('textbox', { name: 'HEX 颜色' }).fill('#284b63');
        await options.getByRole('button', { name: '保存外观' }).click();
        await expect(panel).toHaveCSS('background-color', 'rgb(40, 75, 99)');
        await expect(panel).toHaveCSS('color', 'rgb(255, 255, 255)');
        await page.getByRole('combobox').fill('@');
        await expect(page.getByRole('option')).toHaveCount(5);
        await expect(page.getByRole('button', { name: '外观与设置' })).toBeInViewport();
        await expect
                .poll(() => panel.evaluate((element) => element.scrollWidth <= element.clientWidth))
                .toBe(true);
});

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
        const panel = page.getByRole('region', { name: 'Yumi 搜索面板' });
        await expect
                .poll(() =>
                        panel.evaluate((element) => {
                                const bounds = element.getBoundingClientRect();
                                return (
                                        Math.abs(bounds.left + bounds.width / 2 - innerWidth / 2) <
                                                1 &&
                                        Math.abs(bounds.top + bounds.height / 2 - innerHeight / 2) <
                                                1
                                );
                        }),
                )
                .toBe(true);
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
