import { test, expect } from './fixtures';

test('内置外观预览与保存同步到搜索面板且保留紧凑布局', async ({ page, context, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        await expect(page.getByRole('radio')).toHaveCount(11);
        const panel = await context.newPage();
        await panel.goto(`chrome-extension://${extensionId}/index.html`);
        const region = panel.getByRole('region', { name: 'Yumi 搜索面板' });
        const choices = [
                ['星屿', 'starlight'],
                ['雾凇', 'frost'],
                ['深航', 'deepsea'],
                ['墨紫', 'ink'],
                ['极光', 'aurora'],
                ['晴空', 'daylight'],
                ['霓虹', 'neon'],
                ['桃笺', 'peach'],
                ['流银', 'silver'],
                ['素纸', 'paper'],
        ];
        for (const [name, id] of choices) {
                if (!name || !id) throw new Error('测试样式缺失');
                await page.getByRole('radio', { name: new RegExp(name) }).check();
                await page.getByRole('button', { name: '保存外观' }).click();
                await expect(region).toHaveAttribute('data-theme', id);
                await panel.getByRole('combobox').fill('@');
                await expect(panel.getByRole('option')).toHaveCount(5);
                await expect(panel.getByRole('button', { name: '外观与设置' })).toBeInViewport();
        }
        await panel.reload();
        await expect(region).toHaveAttribute('data-theme', 'paper');
        await expect(panel.getByRole('heading')).toHaveCount(0);
        await expect(panel.getByText('每一次跳转，都在指尖')).toHaveCount(0);
        await expect(panel.getByRole('navigation', { name: '搜索范围' })).toBeHidden();
        await page.reload();
        await expect(page.getByRole('radio', { name: /素纸/ })).toBeChecked();
        await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(245, 246, 248)');
});

test('纯色色轮支持鼠标键盘和 HEX，保存后保留颜色并自动适配文字', async ({
        page,
        context,
        extensionId,
}) => {
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        await page.getByRole('radio', { name: /纯色/ }).check();
        const wheel = page.getByRole('slider', { name: '色相转盘' });
        await wheel.press('Home');
        await wheel.press('Shift+ArrowRight');
        await expect(wheel).toHaveAttribute('aria-valuenow', '10');
        const bounds = await wheel.boundingBox();
        if (!bounds) throw new Error('色轮不可见');
        await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + 5);
        await page.mouse.down();
        await page.mouse.move(bounds.x + bounds.width - 5, bounds.y + bounds.height / 2);
        await page.mouse.up();
        await expect(wheel).toHaveAttribute('aria-valuenow', '90');
        const hex = page.getByRole('textbox', { name: 'HEX 颜色' });
        await hex.fill('#invalid');
        await expect(page.getByRole('button', { name: '保存外观' })).toBeDisabled();
        await hex.fill('#284b63');
        await page.getByRole('button', { name: '保存外观' }).click();
        await expect(page.getByText('外观已保存，已打开的搜索面板会同步更新。')).toBeVisible();
        await page.reload();
        await expect(hex).toHaveValue('#284b63');
        const panel = await context.newPage();
        await panel.goto(`chrome-extension://${extensionId}/index.html`);
        const region = panel.getByRole('region', { name: 'Yumi 搜索面板' });
        await expect(region).toHaveAttribute('data-theme', 'solid');
        await expect(region).toHaveCSS('background-color', 'rgb(40, 75, 99)');
        await expect(region).toHaveCSS('color', 'rgb(255, 255, 255)');
        await hex.fill('#ffffff');
        await page.getByRole('button', { name: '保存外观' }).click();
        await expect(region).toHaveCSS('background-color', 'rgb(255, 255, 255)');
        await expect(region).toHaveCSS('color', 'rgb(17, 17, 17)');
});

test('损坏外观回退后仍能搜索并可重新保存', async ({ page, worker, extensionId }) => {
        await worker.evaluate(async () => {
                await chrome.storage.local.set({ appearance: { theme: 'broken' } });
        });
        await page.goto(`chrome-extension://${extensionId}/index.html`);
        await page.getByRole('combobox').fill('react');
        await expect(page.getByRole('option', { name: /使用 Google 搜索/ })).toBeVisible();
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        await expect(page.getByRole('alert')).toContainText('外观设置无效');
        await page.getByRole('radio', { name: /晴空/ }).check();
        await page.getByRole('button', { name: '保存外观' }).click();
        await expect(page.getByRole('alert')).toHaveCount(0);
});
