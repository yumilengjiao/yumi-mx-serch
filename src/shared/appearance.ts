export const appearanceIds = [
        'starlight',
        'frost',
        'deepsea',
        'ink',
        'aurora',
        'daylight',
        'neon',
        'peach',
        'silver',
        'paper',
        'solid',
] as const;
export type AppearanceId = (typeof appearanceIds)[number];
export interface Appearance {
        readonly theme: AppearanceId;
        readonly hue: number;
        readonly saturation: number;
        readonly lightness: number;
}
export const defaultAppearance: Appearance = {
        theme: 'deepsea',
        hue: 158,
        saturation: 24,
        lightness: 12,
};
export function parseAppearance(value: unknown): Appearance {
        if (typeof value !== 'object' || value === null) throw new Error('外观设置无效');
        if (
                !('theme' in value) ||
                !('hue' in value) ||
                !('saturation' in value) ||
                !('lightness' in value)
        )
                throw new Error('外观设置无效');
        const theme = appearanceIds.find((id) => id === value.theme);
        if (
                !theme ||
                typeof value.hue !== 'number' ||
                !Number.isFinite(value.hue) ||
                value.hue < 0 ||
                value.hue >= 360 ||
                typeof value.saturation !== 'number' ||
                !Number.isFinite(value.saturation) ||
                value.saturation < 0 ||
                value.saturation > 100 ||
                typeof value.lightness !== 'number' ||
                !Number.isFinite(value.lightness) ||
                value.lightness < 0 ||
                value.lightness > 100
        )
                throw new Error('外观颜色或样式无效');
        return { theme, hue: value.hue, saturation: value.saturation, lightness: value.lightness };
}
