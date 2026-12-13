import { defaultSettings } from '../../src/shared/settings';
import { test, expect } from './fixtures';

test.use({ allowFixtureInjection: true });

test('长警告、打开中和失败提示在面板内部显示，不挤动底栏', async ({ page, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/index.html`);
        const input = page.getByRole('combobox');
        await expect(input).toBeFocused();
        const panel = page.getByRole('region', { name: 'Yumi 搜索面板' });
        const footer = panel.locator('footer');
        const bounds = await footer.boundingBox();
        await page.evaluate(() => {
                const send: (request: { type: string }) => Promise<unknown> =
                        chrome.runtime.sendMessage.bind(chrome.runtime);
                Object.defineProperty(
                        chrome.runtime,
                        'sendMessage',
                        {
                        value: async (request: { type: string }) => {
                                if (request.type === 'search')
                                        return {
                                                ok: true,
                                                data: {
                                                        items: [],
                                                        warnings: ['数据读取失败'.repeat(120)],
                                                },
                                        };
                                if (request.type === 'open') {
                                        await new Promise<void>((resolve) =>
                                                window.addEventListener(
                                                        'finish-open',
                                                        () => resolve(),
                                                        { once: true },
                                                ),
                                        );
                                        return { ok: false, error: '测试打开失败' };
                                }
                                return send(request);
                        },
                }
                );
        });
        await input.fill('sample');
        await expect(page.getByText(/数据读取失败/)).toBeVisible();
        expect(await footer.boundingBox()).toEqual(bounds);
        await input.fill('@gh sample');
        await expect(page.getByRole('option', { name: /GitHub/ })).toBeVisible();
        await input.press('Enter');
        await expect(page.getByText('正在打开…')).toBeInViewport();
        expect(await footer.boundingBox()).toEqual(bounds);
        await page.evaluate(() => window.dispatchEvent(new Event('finish-open')));
        await expect(page.getByRole('alert')).toHaveText('测试打开失败');
        await expect(page.getByRole('alert')).toBeInViewport();
        expect(await footer.boundingBox()).toEqual(bounds);
});

for (const surface of ['工具栏弹窗', '网页面板', '短视口网页面板']) {
        test(`${surface}逐帧保持输入框、候选区和底栏位置稳定`, async ({
                page,
                worker,
                extensionId,
        }) => {
                const popup = surface === '工具栏弹窗';
                const short = surface === '短视口网页面板';
                const viewport = short
                        ? { width: 360, height: 310 }
                        : popup
                          ? { width: 780, height: 600 }
                          : { width: 1100, height: 850 };
                await page.setViewportSize(viewport);
                const engines = Array.from({ length: 18 }, (_, index) => ({
                        id: `test${index}`,
                        name: `Test ${index}`,
                        keyword: `t${index}`,
                        template: 'https://local.yumi.test/?q={query}',
                }));
                await worker.evaluate(async (settings) => chrome.storage.local.set({ settings }), {
                        ...defaultSettings,
                        engines: [...defaultSettings.engines, ...engines],
                });
                if (popup) {
                        await page.goto(`chrome-extension://${extensionId}/index.html`);
                } else {
                        await page.route('https://local.yumi.test/**', (route) =>
                                route.fulfill({
                                        body: '<!doctype html><title>Stable</title>',
                                        contentType: 'text/html',
                                }),
                        );
                        await page.goto('https://local.yumi.test/');
                        await worker.evaluate(async () => {
                                const [tab] = await chrome.tabs.query({
                                        url: 'https://local.yumi.test/*',
                                });
                                if (tab?.id === undefined) throw new Error('缺少测试页面');
                                await chrome.scripting.executeScript({
                                        target: { tabId: tab.id },
                                        files: ['src/content.js'],
                                });
                        });
                }
                const panel = page.getByRole('region', { name: 'Yumi 搜索面板' });
                const input = page.getByRole('combobox');
                await expect(input).toBeFocused();
                const samples = await panel.evaluateHandle((element) => {
                        const frame = new Set<string>();
                        const candidates = new Set<string>();
                        function capture() {
                                if (!element.isConnected) return;
                                const boxes = [
                                        element,
                                        ...element.querySelectorAll('input, .palette-body, footer'),
                                ].map((node) => {
                                        const { x, y, width, height } =
                                                node.getBoundingClientRect();
                                        return [x, y, width, height];
                                });
                                frame.add(JSON.stringify(boxes));
                                const list = element.querySelector('.candidate-area');
                                candidates.add(JSON.stringify(list?.getBoundingClientRect()));
                                requestAnimationFrame(capture);
                        }
                        capture();
                        return { frame, candidates };
                });
                const options = page.getByRole('option');
                await input.fill('@');
                await expect(options).toHaveCount(23);
                await input.press('Alt+p');
                await expect(options.last()).toHaveAttribute('aria-selected', 'true');
                await expect(options.last()).toBeInViewport({ ratio: 1 });
                await input.pressSequentially('github');
                await expect(options).toHaveCount(1);
                await input.press('Enter');
                await expect(input).toHaveValue('@gh ');
                await expect(options).toHaveCount(0);
                await input.pressSequentially('typescript');
                await expect(options).toHaveCount(1);
                await input.fill('@missing');
                await expect(page.getByText('没有匹配的搜索引擎')).toBeVisible();
                await input.fill('');
                await input.pressSequentially('sample');
                await expect(page.getByRole('option', { name: /sample/ })).toBeVisible();
                expect(
                        await samples.evaluate(({ candidates }) => Array.from(candidates)),
                ).toHaveLength(1);
                // Opening help shares the middle row with results, keeping both ends fixed.
                const help = page.getByRole('button', { name: '快捷键', exact: true });
                await help.click();
                await expect(page.getByText('插件运行状态')).toBeVisible();
                await page.getByText('插件运行状态').click();
                await help.click();
                await expect(input).toBeInViewport({ ratio: 1 });
                await expect(page.getByRole('button', { name: '外观与设置' })).toBeInViewport({
                        ratio: 1,
                });
                await expect(panel).toBeInViewport({ ratio: 1 });
                expect(await samples.evaluate(({ frame }) => Array.from(frame))).toHaveLength(1);
        });
}
