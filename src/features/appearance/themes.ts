import type { CSSProperties } from 'react';
import type { Appearance, AppearanceId } from '../../shared/appearance';
import { foreground, toHex } from './color';

interface Theme {
        readonly id: AppearanceId;
        readonly name: string;
        readonly subtitle: string;
        readonly surface: string;
        readonly ink: string;
        readonly accent: string;
        readonly muted: string;
        readonly scheme: 'dark' | 'light';
        readonly layout: 'soft' | 'compact' | 'terminal';
}
export const themes: readonly Theme[] = [
        {
                id: 'starlight',
                name: '星屿',
                subtitle: '暮紫微光 · 柔和留白',
                surface: '#e5def8',
                ink: '#332951',
                accent: '#7150b8',
                muted: '#65557f',
                scheme: 'light',
                layout: 'soft',
        },
        {
                id: 'frost',
                name: '雾凇',
                subtitle: '冷白磨砂 · 轻盈分层',
                surface: '#edf5f6',
                ink: '#203d46',
                accent: '#386c7b',
                muted: '#526c74',
                scheme: 'light',
                layout: 'compact',
        },
        {
                id: 'deepsea',
                name: '深航',
                subtitle: '深蓝石墨 · 紧凑秩序',
                surface: '#252c3b',
                ink: '#e3ebf6',
                accent: '#79d4e6',
                muted: '#acb9cd',
                scheme: 'dark',
                layout: 'terminal',
        },
        {
                id: 'ink',
                name: '墨紫',
                subtitle: '炭黑紫调 · 极简终端',
                surface: '#201e26',
                ink: '#f2eaf7',
                accent: '#d89bec',
                muted: '#b9acc6',
                scheme: 'dark',
                layout: 'terminal',
        },
        {
                id: 'aurora',
                name: '极光',
                subtitle: '蓝紫流光 · 通透层次',
                surface: '#202b40',
                ink: '#eff3ff',
                accent: '#b8b4ff',
                muted: '#b5c0d8',
                scheme: 'dark',
                layout: 'compact',
        },
        {
                id: 'daylight',
                name: '晴空',
                subtitle: '洁白蓝调 · 清晰轻快',
                surface: '#ffffff',
                ink: '#23354a',
                accent: '#2864ac',
                muted: '#596d83',
                scheme: 'light',
                layout: 'compact',
        },
        {
                id: 'neon',
                name: '霓虹',
                subtitle: '青紫描边 · 深色聚焦',
                surface: '#111e2a',
                ink: '#e3f7ff',
                accent: '#6ce7e5',
                muted: '#a2bfcc',
                scheme: 'dark',
                layout: 'terminal',
        },
        {
                id: 'peach',
                name: '桃笺',
                subtitle: '奶油桃粉 · 温柔圆角',
                surface: '#fff9eb',
                ink: '#593d3d',
                accent: '#ad4b68',
                muted: '#87675e',
                scheme: 'light',
                layout: 'soft',
        },
        {
                id: 'silver',
                name: '流银',
                subtitle: '珍珠银灰 · 虹彩浮层',
                surface: '#e3ebef',
                ink: '#34434f',
                accent: '#76517d',
                muted: '#5f6e7b',
                scheme: 'light',
                layout: 'terminal',
        },
        {
                id: 'paper',
                name: '素纸',
                subtitle: '暖白纸感 · 克制线条',
                surface: '#f5f5ef',
                ink: '#323b35',
                accent: '#526957',
                muted: '#677269',
                scheme: 'light',
                layout: 'compact',
        },
        {
                id: 'solid',
                name: '纯色',
                subtitle: '自由调色 · 专属底色',
                surface: '#172620',
                ink: '#ffffff',
                accent: '#ffffff',
                muted: '#ffffff',
                scheme: 'dark',
                layout: 'soft',
        },
];
export function getTheme(appearance: Appearance): Theme {
        const theme = themes.find((item) => item.id === appearance.theme);
        if (!theme) throw new Error('未知内置样式');
        return theme;
}
export function appearanceStyle(appearance: Appearance): CSSProperties {
        const theme = getTheme(appearance);
        const isSolid = theme.id === 'solid';
        const surface = isSolid ? toHex(appearance) : theme.surface;
        const ink = isSolid ? foreground(surface) : theme.ink;
        const tokens: Record<string, string> = {
                '--surface': surface,
                '--ink': ink,
                '--accent': isSolid ? ink : theme.accent,
                '--muted': isSolid ? ink : theme.muted,
                '--border': `color-mix(in srgb, ${ink} 20%, ${surface})`,
                '--selection': `color-mix(in srgb, ${isSolid ? ink : theme.accent} 16%, ${surface})`,
        };
        return {
                ...tokens,
                colorScheme: isSolid ? (ink === '#ffffff' ? 'dark' : 'light') : theme.scheme,
        };
}
