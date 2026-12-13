import { test, expect } from './fixtures';

test('修改快捷键后面板按新键导航、确认和编辑，允许恢复默认', async ({ page, extensionId }) => {
        const options = `chrome-extension://${extensionId}/options.html`;
        await page.goto(options);
        const next = page.getByRole('button', { name: '快捷键 选择下一项', exact: true });
        await expect(next).toHaveText('Alt+n');
        await next.click();
        await next.press('Alt+p');
        const save = page.getByRole('button', { name: '保存设置', exact: true });
        await save.click();
        await expect(page.getByText(/快捷键不能重复/)).toBeVisible();
        for (const [label, key] of [
                ['选择下一项', 'Alt+j'],
                ['打开当前候选', 'Control+Enter'],
                ['确认搜索引擎', 'Alt+m'],
                ['剪切到行首', 'Alt+i'],
        ] as const) {
                const button = page.getByRole('button', { name: `快捷键 ${label}`, exact: true });
                await button.click();
                await button.press(key);
        }
        await save.click();
        await expect(page.getByText('设置已保存。')).toBeVisible();
        await page.goto(`chrome-extension://${extensionId}/index.html`);
        const input = page.getByRole('combobox');
        await input.fill('@');
        await expect(page.getByRole('option')).toHaveCount(5);
        await expect(page.getByText('Alt+j')).toBeVisible();
        await input.press('Alt+n');
        await input.press('Alt+j');
        await input.press('Control+Enter');
        await expect(input).toHaveValue('@b ');
        await input.press('Alt+i');
        await expect(input).toHaveValue('');
        await input.fill('@gh');
        await expect(page.getByRole('option')).toContainText('Alt+m确认');
        await input.press('Alt+m');
        await expect(input).toHaveValue('@gh ');
        await page.goto(options);
        await expect(next).toHaveText('Alt+j');
        await page.getByRole('button', { name: '恢复默认快捷键' }).click();
        await save.click();
        await expect(page.getByText('设置已保存。')).toBeVisible();
        await page.reload();
        await expect(next).toHaveText('Alt+n');
});

test('已启用插件与面板自定义键双向校验', async ({ page, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        const next = page.getByRole('button', { name: '快捷键 选择下一项', exact: true });
        await next.click();
        await next.press('Alt+Shift+u');
        const save = page.getByRole('button', { name: '保存设置', exact: true });
        await save.click();
        await expect(page.getByText('设置已保存。')).toBeVisible();
        await page.getByRole('checkbox', { name: '启用 开发者工具示例' }).check();
        const pluginSave = page.getByRole('button', { name: '保存 开发者工具示例' });
        await pluginSave.click();
        await expect(page.getByText(/与插件「开发者工具示例」冲突/)).toBeVisible();
        await page.getByRole('textbox', { name: '快捷键 uuid（留空禁用）' }).fill('Alt+j');
        await pluginSave.click();
        await expect(page.getByText(/插件配置已保存/)).toBeVisible();
        await next.click();
        await next.press('Alt+j');
        await save.click();
        await expect(page.getByText(/与插件「开发者工具示例」冲突/)).toBeVisible();
});
