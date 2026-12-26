import type { Worker } from '@playwright/test';
import { test, expect } from './fixtures';

test.use({ allowFixtureInjection: true });

// Dispatch the registered browser command, not a keyboard event on the page.
async function toggleSearch(worker: Worker, url: string) {
        await worker.evaluate(async (target) => {
                function supportsDispatch(
                        event: typeof chrome.commands.onCommand,
                ): event is typeof event & {
                        dispatch(command: string, tab: chrome.tabs.Tab): void;
                } {
                        return 'dispatch' in event && typeof event.dispatch === 'function';
                }
                const event = chrome.commands.onCommand;
                if (!supportsDispatch(event)) throw new Error('测试浏览器不支持分发扩展命令');
                const tab = (await chrome.tabs.query({ active: true })).find(
                        (item) => item.url === target,
                );
                if (!tab) throw new Error(`找不到活动标签页 ${target}`);
                event.dispatch('toggle-search', tab);
        }, url);
}

function tabState(worker: Worker) {
        return worker.evaluate(async () =>
                (await chrome.tabs.query({})).map(({ id, windowId, active, url }) => ({
                        id,
                        windowId,
                        active,
                        url,
                })),
        );
}

async function expectToolbarPopup(worker: Worker, url: string) {
        const before = await tabState(worker);
        await toggleSearch(worker, url);
        await expect
                .poll(() =>
                        worker.evaluate(() =>
                                chrome.runtime.getContexts({
                                        contextTypes: [chrome.runtime.ContextType.POPUP],
                                        documentUrls: [chrome.runtime.getURL('index.html')],
                                }),
                        ),
                )
                .toHaveLength(1);
        expect(await tabState(worker)).toEqual(before);
        expect(await worker.evaluate(() => chrome.action.getBadgeText({}))).toBe('');
}

test('快速重复触发命令只打开一个网页搜索面板', async ({ page, worker }) => {
        const url = 'https://local.yumi.test/';
        await page.route(url, (route) =>
                route.fulfill({ contentType: 'text/html', body: '<!doctype html><h1>页面</h1>' }),
        );
        await page.goto(url);
        await worker.evaluate(async (target) => {
                function supportsDispatch(
                        event: typeof chrome.commands.onCommand,
                ): event is typeof event & {
                        dispatch(command: string, tab: chrome.tabs.Tab): void;
                } {
                        return 'dispatch' in event && typeof event.dispatch === 'function';
                }
                const event = chrome.commands.onCommand;
                if (!supportsDispatch(event)) throw new Error('测试浏览器不支持分发扩展命令');
                const tab = (await chrome.tabs.query({ active: true })).find(
                        (item) => item.url === target,
                );
                if (!tab) throw new Error(`找不到活动标签页 ${target}`);
                for (let index = 0; index < 5; index += 1) event.dispatch('toggle-search', tab);
        }, url);
        await expect(page.locator('[data-yumi-mx-root]')).toHaveCount(1);
        await expect(page.getByRole('dialog', { name: 'Yumi 搜索' })).toBeVisible();
        expect(
                (await tabState(worker)).filter((tab) =>
                        tab.url?.startsWith('chrome-extension://'),
                ),
        ).toHaveLength(0);
});

test('内置新标签页打开工具栏搜索弹窗且不创建标签页或窗口', async ({ page, worker }) => {
        const url = 'chrome://newtab/';
        await page.goto(url);
        await expectToolbarPopup(worker, url);
});

test('工具栏搜索弹窗收到 Alt+X 时自行关闭', async ({ page, extensionId }) => {
        await page.addInitScript(() => {
                Object.defineProperties(window, {
                        close: {
                                configurable: true,
                                value: () => {
                                        document.documentElement.dataset.closed = 'true';
                                },
                        },
                });
        });
        await page.goto(`chrome-extension://${extensionId}/index.html`);
        await expect(page.locator('.palette')).toBeVisible();
        await page.keyboard.press('Alt+x');
        await expect(page.locator('html')).toHaveAttribute('data-closed', 'true');
});

test('工具栏搜索弹窗打开时扩展命令会关闭弹窗', async ({ page, worker }) => {
        const url = 'chrome://newtab/';
        await page.goto(url);
        await toggleSearch(worker, url);
        await expect
                .poll(() =>
                        worker.evaluate(() =>
                                chrome.runtime.getContexts({
                                        contextTypes: [chrome.runtime.ContextType.POPUP],
                                        documentUrls: [chrome.runtime.getURL('index.html')],
                                }),
                        ),
                )
                .toHaveLength(1);
        await worker.evaluate(async (target) => {
                const tab = (await chrome.tabs.query({ active: true })).find(
                        (item) => item.url === target,
                );
                if (!tab) throw new Error(`找不到活动标签页 ${target}`);
                function supportsDispatch(
                        event: typeof chrome.commands.onCommand,
                ): event is typeof event & {
                        dispatch(command: string, commandTab: chrome.tabs.Tab): void;
                } {
                        return 'dispatch' in event && typeof event.dispatch === 'function';
                }
                const event = chrome.commands.onCommand;
                if (!supportsDispatch(event)) throw new Error('测试浏览器不支持分发扩展命令');
                event.dispatch('toggle-search', tab);
        }, url);
        await expect
                .poll(() =>
                        worker.evaluate(() =>
                                chrome.runtime.getContexts({
                                        contextTypes: [chrome.runtime.ContextType.POPUP],
                                        documentUrls: [chrome.runtime.getURL('index.html')],
                                }),
                        ),
                )
                .toHaveLength(0);
});

test('没有文档根节点时使用工具栏搜索弹窗', async ({ page, worker }) => {
        const url = 'https://local.yumi.test/empty';
        await page.route(url, (route) =>
                route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
        );
        await page.goto(url);
        await page.evaluate(() => document.documentElement.remove());
        await expectToolbarPopup(worker, url);
        expect(await page.evaluate(() => document.documentElement === null)).toBe(true);
});

test('网页仍在解析 head 时即可输入，加载完成后保留面板', async ({ page, worker }) => {
        const url = 'https://local.yumi.test/slow';
        const blocker = Promise.withResolvers<void>();
        await page.route(`${url}.js`, async (route) => {
                await blocker.promise;
                await route.fulfill({ contentType: 'text/javascript', body: '' });
        });
        await page.route(url, (route) =>
                route.fulfill({
                        contentType: 'text/html',
                        body: '<!doctype html><head><script src="/slow.js"></script></head><body>Ready</body>',
                }),
        );
        const request = page.waitForRequest(`${url}.js`);
        await page.goto(url, { waitUntil: 'commit' });
        await request;
        const input = page.getByRole('combobox');
        try {
                await toggleSearch(worker, url);
                await expect(input).toBeFocused();
                await input.fill('early');
                expect(
                        await page.evaluate(
                                () => document.readyState === 'loading' && !document.body,
                        ),
                ).toBe(true);
        } finally {
                blocker.resolve();
        }
        await page.waitForLoadState('load');
        await expect(input).toHaveValue('early');
        await input.press('Escape');
        await expect(input).toHaveCount(0);
});

test('唤出面板时网页背景从清晰逐渐变模糊', async ({ page, worker }) => {
        const url = 'https://local.yumi.test/';
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.route(url, (route) =>
                route.fulfill({ contentType: 'text/html', body: '<!doctype html><h1>原网页</h1>' }),
        );
        await page.goto(url);
        await page.evaluate(() => {
                const observer = new MutationObserver(() => {
                        const dialog = document
                                .querySelector('[data-yumi-mx-root]')
                                ?.shadowRoot?.querySelector('dialog[open]');
                        if (!dialog) return;
                        observer.disconnect();
                        for (const animation of dialog.getAnimations({ subtree: true })) {
                                animation.pause();
                        }
                });
                observer.observe(document.documentElement, { childList: true });
        });
        await toggleSearch(worker, url);
        const dialog = page.getByRole('dialog', { name: 'Yumi 搜索' });
        const { start, middle, end } = await dialog.evaluate((element) => {
                const [animation] = element.getAnimations({ subtree: true });
                const duration = animation?.effect?.getComputedTiming().activeDuration;
                if (!animation || typeof duration !== 'number' || duration <= 0)
                        throw new Error('蒙版没有入场动画');
                const sample = (progress: number) => {
                        animation.currentTime = progress * duration;
                        const style = getComputedStyle(element, '::backdrop');
                        return {
                                blur: Number.parseFloat(style.backdropFilter.slice('blur('.length)),
                                color: style.backgroundColor,
                        };
                };
                return { start: sample(0), middle: sample(0.5), end: sample(0.99) };
        });
        expect(start.blur).toBe(0);
        expect(start.color).toBe('rgba(0, 0, 0, 0)');
        expect(middle.blur).toBeGreaterThan(0);
        expect(middle.blur).toBeLessThan(end.blur);
        expect(middle.color).not.toBe(start.color);
        expect(middle.color).not.toBe(end.color);
        expect(end.blur).toBeCloseTo(5);
});

test('减少动态效果时直接显示蒙版，关闭后恢复原网页焦点', async ({ page, worker }) => {
        const url = 'https://local.yumi.test/';
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.route(url, (route) =>
                route.fulfill({
                        contentType: 'text/html; charset=utf-8',
                        body: '<!doctype html><input aria-label="原网页输入">',
                }),
        );
        await page.goto(url);
        const original = page.getByRole('textbox', { name: '原网页输入' });
        await original.fill('原有内容');
        const before = await tabState(worker);
        await toggleSearch(worker, url);
        const dialog = page.getByRole('dialog', { name: 'Yumi 搜索' });
        await expect(dialog.getByRole('combobox')).toBeFocused();
        await expect
                .poll(() =>
                        dialog.evaluate((element) => {
                                const backdrop = getComputedStyle(element, '::backdrop');
                                return (
                                        element.matches(':modal') &&
                                        backdrop.animationName === 'none' &&
                                        backdrop.backdropFilter === 'blur(5px)' &&
                                        backdrop.backgroundColor !== 'rgba(0, 0, 0, 0)'
                                );
                        }),
                )
                .toBe(true);
        expect(await tabState(worker)).toEqual(before);
        await toggleSearch(worker, url);
        await expect(dialog).toHaveCount(0);
        await expect(original).toBeFocused();
        await expect(original).toHaveValue('原有内容');
        expect(await tabState(worker)).toEqual(before);
});
