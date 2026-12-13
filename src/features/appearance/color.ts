import type { Appearance } from '../../shared/appearance';

type Color = Pick<Appearance, 'hue' | 'saturation' | 'lightness'>;
export function toHex(color: Color): string {
        const saturation = color.saturation / 100;
        const lightness = color.lightness / 100;
        const amplitude = saturation * Math.min(lightness, 1 - lightness);
        const channel = (offset: number) => {
                const position = (offset + color.hue / 30) % 12;
                const value =
                        lightness -
                        amplitude * Math.max(-1, Math.min(
                                position - 3,
                                9 - position,
                                1
                        ));
                return Math.round(255 * value)
                        .toString(16)
                        .padStart(2, '0');
        };
        return `#${channel(0)}${channel(8)}${channel(4)}`;
}
export function fromHex(text: string): Color | undefined {
        if (!/^#[\da-f]{6}$/iu.test(text)) return undefined;
        const red = Number.parseInt(text.slice(1, 3), 16) / 255;
        const green = Number.parseInt(text.slice(3, 5), 16) / 255;
        const blue = Number.parseInt(text.slice(5, 7), 16) / 255;
        const high = Math.max(
                red,
                green,
                blue
        );
        const low = Math.min(
                red,
                green,
                blue
        );
        const delta = high - low;
        const lightness = (high + low) / 2;
        const hue =
                delta === 0
                        ? 0
                        : high === red
                          ? ((green - blue) / delta + 6) % 6
                          : high === green
                            ? (blue - red) / delta + 2
                            : (red - green) / delta + 4;
        return {
                hue: hue * 60,
                saturation: delta === 0 ? 0 : (delta / (1 - Math.abs(2 * lightness - 1))) * 100,
                lightness: lightness * 100,
        };
}
export function foreground(hex: string): '#ffffff' | '#111111' {
        const channels = [1, 3, 5].map((offset) => {
                const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
                return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        const luminance =
                (channels[0] ?? 0) * 0.2126 +
                (channels[1] ?? 0) * 0.7152 +
                (channels[2] ?? 0) * 0.0722;
        return (luminance + 0.05) / 0.055 >= 1.05 / (luminance + 0.05) ? '#111111' : '#ffffff';
}
export function hueFromPoint(x: number, y: number): number {
        return ((Math.atan2(y, x) * 180) / Math.PI + 450) % 360;
}
