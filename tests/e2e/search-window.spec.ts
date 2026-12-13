import type { Worker } from '@playwright/test';
import { defaultSettings } from '../../src/shared/settings';
import { test, expect } from './fixtures';

// Exercise the installed command listener. Headless page key presses do not
// dispatch browser accelerators, so deliver the command in the service worker.
async function toggleSearch(worker: Worker, tabId: number) {
        await worker.evaluate(async (id) => {
                function supportsDispatch(
                        event: typeof chrome.commands.onCommand,
                ): event is typeof event & {
                        dispatch(command: string, tab: chrome.tabs.Tab): void;
                } {
                        return 'dispatch' in event && typeof event.dispatch === 'function';
                }
                const event = chrome.commands.onCommand;
                if (!supportsDispatch(event)) throw new Error('测试浏览器不支持分发扩展命令');
                event.dispatch('toggle-search', await chrome.tabs.get(id));
        }, tabId);
}

async function getTab(worker: Worker, url: string) {
        return worker.evaluate(async (target) => {
                const tab = (await chrome.tabs.query({})).find((item) => item.url === target);
                if (tab?.id === undefined) throw new Error(`找不到标签页 ${target}`);
                return { id: tab.id, windowId: tab.windowId };
        }, url);
}

test('内置新标签页命令打开独立搜索窗，再次触发关闭且图标没有徽标', async ({
        page,
        context,
        worker,
}) => {
        await page.goto('chrome://newtab/');
        const origin = await getTab(worker, 'chrome://newtab/');
        const opened = context.waitForEvent('page');
        await toggleSearch(worker, origin.id);
        const panel = await opened;
        await expect(panel.getByRole('combobox')).toBeFocused();
        const search = await getTab(worker, panel.url());
        expect(search.windowId).not.toBe(origin.windowId);
        expect(
                await worker.evaluate((id) => chrome.windows.get(id), search.windowId),
        ).toMatchObject({
                type: 'popup',
        });
        await toggleSearch(worker, search.id);
        await expect.poll(() => panel.isClosed()).toBe(true);
        expect(await getTab(worker, 'chrome://newtab/')).toEqual(origin);
        expect(await worker.evaluate(() => chrome.action.getBadgeText({}))).toBe('');
});

test('独立搜索窗在原窗口新建搜索结果并保留新标签页', async ({ page, context, worker }) => {
        const url = 'https://local.yumi.test/search?q=';
        await context.route(`${url}**`, (route) => route.fulfill({ body: 'result' }));
        await worker.evaluate((settings) => chrome.storage.local.set({ settings }), {
                ...defaultSettings,
                engines: defaultSettings.engines.map((engine) => ({
                        ...engine,
                        template: `${url}{query}`,
                })),
        });
        await page.goto('chrome://newtab/');
        const origin = await getTab(worker, 'chrome://newtab/');
        const opened = context.waitForEvent('page');
        await toggleSearch(worker, origin.id);
        const panel = await opened;
        const input = panel.getByRole('combobox');
        await input.fill('yumi');
        await expect(panel.getByRole('option', { name: /使用 Google 搜索/ })).toBeVisible();
        const result = context.waitForEvent('page');
        await input.press('Enter');
        await expect(await result).toHaveURL(`${url}yumi`);
        await expect.poll(() => panel.isClosed()).toBe(true);
        expect((await getTab(worker, `${url}yumi`)).windowId).toBe(origin.windowId);
        expect(await getTab(worker, 'chrome://newtab/')).toEqual(origin);
});
