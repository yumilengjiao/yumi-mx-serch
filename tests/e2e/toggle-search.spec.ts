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

test('内置新标签页打开工具栏搜索弹窗且不创建标签页或窗口', async ({ page, worker }) => {
        const url = 'chrome://newtab/';
        await page.goto(url);
        await expectToolbarPopup(worker, url);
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

test('快捷键在原网页显示模糊蒙版并在再次触发时恢复焦点', async ({ page, worker }) => {
        const url = 'https://local.yumi.test/';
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
                                        backdrop.backdropFilter.includes('blur(') &&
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
