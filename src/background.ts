import { callPluginService, loadPluginSnapshot, savePluginPreferences } from './plugins/services';
import { checkShortcutConflicts, currentShortcut } from './browser/shortcut-conflicts';
import { toggleSearch } from './browser/toggle-search';
import { searchWindowOrigin } from './browser/search-window';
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
                        return loadPluginSnapshot();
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
                        checkShortcutConflicts(
                                request.settings.shortcuts,
                                (await loadPluginSnapshot()).configuration,
                                await currentShortcut(),
                        );
                        await saveSettings(request.settings);
                        return null;
                case 'search':
                        return searchBrowser(request.text);
                case 'open': {
                        const originTabId =
                                (sender.url ? searchWindowOrigin(sender.url) : undefined) ??
                                sender.tab?.id;
                        await openDestination({
                                ...request,
                                ...(originTabId === undefined ? {} : { originTabId }),
                        });
                        return null;
                }
                case 'options:open':
                        await extension.runtime.openOptionsPage();
                        return null;
                case 'popup:close':
                        if (sender.url !== extension.runtime.getURL('index.html'))
                                throw new Error('无权关闭搜索弹窗');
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

async function closeToolbarPopupOrToggle(tab?: chrome.tabs.Tab): Promise<void> {
        if (extension.runtime.getContexts) {
                const contexts = await extension.runtime.getContexts({
                        contextTypes: [chrome.runtime.ContextType.POPUP],
                        documentUrls: [extension.runtime.getURL('index.html')],
                });
                if (contexts.length > 0) {
                        await extension.runtime.sendMessage({ type: 'popup:close' });
                        return;
                }
        }
        await toggleSearch(tab);
}

extension.commands.onCommand.addListener((command, tab) => {
        if (command !== 'toggle-search') return;
        void closeToolbarPopupOrToggle(tab).catch((error: unknown) => {
                console.error('无法切换搜索面板', getErrorMessage(error));
        });
});
