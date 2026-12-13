import {
        callPluginService,
        loadPluginConfiguration,
        savePluginPreferences,
} from './plugins/services';
import contentScript from './content.tsx?script&iife';
import { extension } from './shared/extension-api';
import { loadSettings, openDestination, saveSettings, searchBrowser } from './browser/repository';
import { getErrorMessage, parseRequest, type Response } from './shared/messaging';

async function handleRequest(
        value: unknown,
        sender: chrome.runtime.MessageSender,
): Promise<unknown> {
        if (sender.id !== extension.runtime.id) throw new Error('无权访问扩展');
        const request = parseRequest(value);
        switch (request.type) {
                case 'plugins:get':
                        return loadPluginConfiguration();
                case 'plugins:save':
                        if (!sender.url?.startsWith(extension.runtime.getURL('options.html')))
                                throw new Error('请在设置页面管理插件');
                        await savePluginPreferences(request.pluginId, request.preferences);
                        return null;
                case 'plugins:service':
                        return callPluginService(request, sender.tab?.id);
                case 'settings:get':
                        return loadSettings();
                case 'settings:save':
                        if (sender.tab && !sender.url?.startsWith(extension.runtime.getURL('')))
                                throw new Error('请在设置页面修改配置。');
                        await saveSettings(request.settings);
                        return null;
                case 'search':
                        return searchBrowser(request.text);
                case 'open':
                        await openDestination({
                                ...request,
                                ...(sender.tab?.id === undefined
                                        ? {}
                                        : { originTabId: sender.tab.id }),
                        });
                        return null;
                case 'options:open':
                        await extension.runtime.openOptionsPage();
                        return null;
                default: {
                        const exhaustive: never = request;
                        return exhaustive;
                }
        }
}

extension.runtime.onMessage.addListener(
        (
                value: unknown,
                sender,
                respond: (response: Response) => void
        ) => {
                async function reply() {
                        try {
                                respond({ ok: true, data: await handleRequest(value, sender) });
                        } catch (error) {
                                respond({ ok: false, error: getErrorMessage(error) });
                        }
                }
                void reply();
                return true;
        },
);

async function showPalette() {
        try {
                const [tab] = await extension.tabs.query({ active: true, currentWindow: true });
                if (!tab?.id) throw new Error('找不到当前标签页');
                await extension.scripting.executeScript({
                        target: { tabId: tab.id },
                        files: [contentScript],
                });
                await extension.action.setBadgeText({ text: '' });
        } catch {
                try {
                        await extension.action.openPopup();
                } catch {
                        await extension.action.setBadgeText({ text: 'M-x' });
                        await extension.action.setTitle({
                                title: '当前页面无法注入，请点击工具栏图标打开搜索。',
                        });
                }
        }
}

extension.commands.onCommand.addListener((command) => {
        if (command === 'toggle-search') void showPalette();
});
