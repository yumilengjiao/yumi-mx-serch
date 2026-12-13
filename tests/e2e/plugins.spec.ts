import { test, expect } from './fixtures';

test('插件配置持久化，命令、Provider 与快捷键执行后停用即时撤销', async ({
        page,
        context,
        extensionId,
        worker,
}) => {
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        const enabled = page.getByRole('checkbox', { name: '启用 开发者工具示例' });
        await expect(enabled).not.toBeChecked();
        await enabled.check();
        await page.getByRole('textbox', { name: '结果前缀' }).fill('我的工具');
        await page.getByRole('button', { name: '保存 开发者工具示例' }).click();
        await expect(page.getByText('插件配置已保存，已打开的面板会自动更新。')).toBeVisible();
        await page.reload();
        await expect(enabled).toBeChecked();
        await expect(page.getByRole('textbox', { name: '结果前缀' })).toHaveValue('我的工具');
        const panel = await context.newPage();
        await panel.goto(`chrome-extension://${extensionId}/index.html`);
        const input = panel.getByRole('combobox');
        await input.fill('uuid');
        await expect(panel.getByRole('option', { name: /我的工具：生成 UUID/ })).toBeVisible();
        await input.press('Enter');
        const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
        await expect(input).toHaveValue(uuid);
        const first = await input.inputValue();
        await expect
                .poll(() =>
                        worker.evaluate(
                                async () =>
                                        (
                                                await chrome.storage.local.get(
                                                        'plugin:developer-tools:last-uuid',
                                                )
                                        )['plugin:developer-tools:last-uuid'],
                        ),
                )
                .toBe(first);
        await input.fill('> uuid');
        await expect(panel.getByRole('option', { name: /生成 UUID/ })).toHaveCount(1);
        await input.press('Enter');
        await expect(input).toHaveValue(uuid);
        await input.fill('');
        await input.press('Alt+Shift+u');
        await expect(input).toHaveValue(uuid);
        await expect(panel.getByRole('button', { name: '生成 UUID', exact: true })).toBeVisible();
        await expect(panel.getByRole('region', { name: 'Yumi 搜索面板' })).toHaveCSS(
                '--accent',
                '#b8c7ff',
        );
        await enabled.uncheck();
        await page.getByRole('button', { name: '保存 开发者工具示例' }).click();
        await expect(panel.getByRole('button', { name: '生成 UUID', exact: true })).toHaveCount(0);
        await input.fill('> uuid');
        await expect(panel.getByRole('option')).toHaveCount(0);
        await input.press('Alt+Shift+u');
        await expect(input).toHaveValue('> uuid');
        await input.fill('react');
        await expect(panel.getByRole('option', { name: /使用 Google 搜索/ })).toBeVisible();
});

test('插件快捷键修改、禁用与宿主保留键校验持久化', async ({ page, context, extensionId }) => {
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        await page.getByRole('checkbox', { name: '启用 开发者工具示例' }).check();
        const binding = page.getByRole('textbox', { name: '快捷键 uuid（留空禁用）' });
        const save = page.getByRole('button', { name: '保存 开发者工具示例' });
        await expect(binding).toHaveValue('Alt+Shift+u');
        await binding.fill('Alt+Shift+j');
        await save.click();
        await expect(page.getByText('插件配置已保存，已打开的面板会自动更新。')).toBeVisible();
        await page.reload();
        await expect(binding).toHaveValue('Alt+Shift+j');
        const panel = await context.newPage();
        await panel.goto(`chrome-extension://${extensionId}/index.html`);
        await expect(panel.getByRole('button', { name: '生成 UUID', exact: true })).toBeVisible();
        const input = panel.getByRole('combobox');
        await input.fill('unchanged');
        await input.press('Alt+Shift+u');
        await expect(input).toHaveValue('unchanged');
        await input.press('Alt+Shift+j');
        await expect(input).toHaveValue(/^[\da-f-]{36}$/u);
        await binding.fill('Alt+n');
        await save.click();
        await expect(page.getByText('快捷键与宿主保留按键冲突')).toBeVisible();
        await page.reload();
        await expect(binding).toHaveValue('Alt+Shift+j');
        await binding.fill('');
        await save.click();
        await expect(page.getByText('插件配置已保存，已打开的面板会自动更新。')).toBeVisible();
        await page.reload();
        await expect(binding).toHaveValue('');
        await panel.reload();
        await expect(panel.getByRole('button', { name: '生成 UUID', exact: true })).toBeVisible();
        await input.fill('> uuid');
        await expect(panel.getByRole('option', { name: /生成 UUID/ })).toBeVisible();
        await input.press('Alt+Shift+j');
        await expect(input).toHaveValue('> uuid');
        await input.press('Enter');
        await expect(input).toHaveValue(/^[\da-f-]{36}$/u);
});

test('损坏插件配置可以在设置页恢复并重新启用', async ({ page, extensionId, worker }) => {
        await worker.evaluate(async () => {
                await chrome.storage.local.set({
                        plugins: { 'developer-tools': { enabled: true, settings: { prefix: 42 } } },
                });
        });
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        await expect(page.getByRole('alert')).toContainText('已安全停用');
        const enabled = page.getByRole('checkbox', { name: '启用 开发者工具示例' });
        await expect(enabled).not.toBeChecked();
        await expect(page.getByRole('textbox', { name: '结果前缀' })).toHaveValue('UUID');
        await enabled.check();
        await page.getByRole('button', { name: '保存 开发者工具示例' }).click();
        await expect(page.getByText('插件配置已保存，已打开的面板会自动更新。')).toBeVisible();
        await page.reload();
        await expect(enabled).toBeChecked();
        await expect(page.getByRole('alert')).toHaveCount(0);
        await page.getByRole('button', { name: '恢复默认 开发者工具示例' }).click();
        await expect(enabled).not.toBeChecked();
        await page.getByRole('button', { name: '保存 开发者工具示例' }).click();
        await expect(page.getByText('插件配置已保存，已打开的面板会自动更新。')).toBeVisible();
        await page.reload();
        await expect(enabled).not.toBeChecked();
});

test('插件服务拒绝未声明能力和停用后的访问', async ({ page, extensionId, worker }) => {
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        await page.getByRole('checkbox', { name: '启用 开发者工具示例' }).check();
        await page.getByRole('button', { name: '保存 开发者工具示例' }).click();
        await expect(page.getByText('插件配置已保存，已打开的面板会自动更新。')).toBeVisible();
        const denied: unknown = await page.evaluate(() =>
                chrome.runtime.sendMessage({
                        type: 'plugins:service',
                        pluginId: 'developer-tools',
                        operation: 'browser:open',
                        args: { url: 'https://example.com', newTab: true },
                }),
        );
        expect(denied).toEqual({ ok: false, error: '插件未声明能力 browser.open' });
        await page.getByRole('checkbox', { name: '启用 开发者工具示例' }).uncheck();
        await page.getByRole('button', { name: '保存 开发者工具示例' }).click();
        await expect
                .poll(() =>
                        worker.evaluate(
                                async () => (await chrome.storage.local.get('plugins')).plugins,
                        ),
                )
                .toEqual({ 'developer-tools': { enabled: false, settings: { prefix: 'UUID' } } });
        const disabled: unknown = await page.evaluate(() =>
                chrome.runtime.sendMessage({
                        type: 'plugins:service',
                        pluginId: 'developer-tools',
                        operation: 'storage:get',
                        args: { key: 'last-uuid' },
                }),
        );
        expect(disabled).toEqual({ ok: false, error: '插件未启用' });
});
