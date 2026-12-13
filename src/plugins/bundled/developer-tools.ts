import { definePlugin } from '../api';

export const developerTools = definePlugin({
        manifest: {
                id: 'developer-tools',
                name: '开发者工具示例',
                description:
                        '演示 Provider、动作、快捷键、主题、配置和独立存储。输入 uuid 或 > 查看命令。',
                version: '1.0.0',
                apiVersion: 1,
                capabilities: ['storage'],
                settings: [{ id: 'prefix', label: '结果前缀', type: 'text', default: 'UUID' }],
        },
        activate(context) {
                context.register({
                        type: 'action',
                        id: 'uuid',
                        title: '生成 UUID',
                        description: '生成 UUID 并记录到插件存储',
                        async execute() {
                                const value = crypto.randomUUID();
                                await context.services.storage.set('last-uuid', value);
                                return {
                                        query: value,
                                        message: `${String(context.settings.prefix)}：${value}`,
                                };
                        },
                });
                context.register({
                        type: 'provider',
                        id: 'tools',
                        provide({ query }) {
                                return query.trim().toLowerCase() === 'uuid'
                                        ? [
                                                  {
                                                          id: 'uuid',
                                                          title: `${String(context.settings.prefix)}：生成 UUID`,
                                                          description: '生成并保存到插件独立存储',
                                                          action: 'uuid',
                                                  },
                                          ]
                                        : [];
                        },
                });
                context.register({
                        type: 'keybinding',
                        id: 'uuid',
                        key: 'Alt+Shift+u',
                        action: 'uuid',
                });
                context.register({ type: 'theme', id: 'accent', tokens: { accent: '#b8c7ff' } });
                context.register({
                        type: 'ui',
                        id: 'tools',
                        slot: 'toolbar',
                        title: '生成 UUID',
                        text: 'Alt+Shift+u',
                        action: 'uuid',
                });
                context.register({
                        type: 'ui',
                        id: 'status',
                        slot: 'status',
                        title: '开发者工具',
                        text: '输入 uuid 或 > developer-tools/uuid',
                });
        },
});
