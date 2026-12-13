import { test, expect } from './fixtures';

test.use({ allowFixtureInjection: true });

test('磨砂主题实际透出网页底色，独立描边不遮挡面板，纯色不透底', async ({ page, worker }) => {
        await page.route('https://local.yumi.test/**', (route) =>
                route.fulfill({
                        body: '<!doctype html><title>Backdrop</title>',
                        contentType: 'text/html',
                }),
        );
        await page.goto('https://local.yumi.test/');
        await worker.evaluate(async () => {
                const [tab] = await chrome.tabs.query({ url: 'https://local.yumi.test/*' });
                if (tab?.id === undefined) throw new Error('缺少测试页面');
                await chrome.scripting.executeScript({
                        target: { tabId: tab.id },
                        files: ['src/content.js'],
                });
        });
        await page.getByRole('combobox').fill('@');
        await expect(page.getByRole('option')).toHaveCount(5);
        const panel = page.getByRole('region', { name: 'Yumi 搜索面板' });
        async function sample(background: string) {
                await page.evaluate((color) => {
                        document.documentElement.style.background = color;
                }, background);
                // Sample empty space in the second row, away from text, focus and shadows.
                const row = await page.getByRole('option').nth(1).boundingBox();
                if (!row) throw new Error('未显示候选');
                return page.screenshot({
                        clip: {
                                x: Math.floor(row.x + row.width / 2),
                                y: Math.floor(row.y + 5),
                                width: 12,
                                height: 6,
                        },
                });
        }
        for (const theme of ['starlight', 'frost', 'aurora', 'neon', 'silver', 'solid']) {
                await worker.evaluate(
                        async (theme) =>
                                chrome.storage.local.set({
                                        appearance: {
                                                theme,
                                                hue: 153,
                                                saturation: 20,
                                                lightness: 10,
                                        },
                                }),
                        theme,
                );
                await expect(panel).toHaveAttribute('data-theme', theme);
                const glass = theme !== 'solid';
                if (glass) await expect(panel).toHaveCSS('backdrop-filter', /blur\(/);
                if (theme === 'silver' || theme === 'neon') {
                        const rim = await panel.evaluate(
                                (element) => getComputedStyle(element, '::before').maskComposite,
                        );
                        expect(rim).toContain('exclude');
                }
                const blue = await sample('#0040ff');
                const red = await sample('#ff4000');
                expect(blue.equals(red), theme).toBe(!glass);
        }
});
