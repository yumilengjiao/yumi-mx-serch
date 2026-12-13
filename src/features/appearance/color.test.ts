import { describe, expect, it } from 'vitest';
import { defaultAppearance, parseAppearance } from '../../shared/appearance';
import { foreground, fromHex, hueFromPoint, toHex } from './color';

describe('纯色转换与外观校验', () => {
        it.each(['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#284b63', '#808080'])(
                'HEX %s 可无损往返',
                (hex) => {
                        const color = fromHex(hex);
                        expect(color).toBeDefined();
                        if (!color) throw new Error('颜色解析失败');
                        expect(toHex(color)).toBe(hex);
                },
        );
        it.each(['#fff', 'red', '#gg0000', '#ffffff00'])('拒绝无效颜色 %s', (hex) => {
                expect(fromHex(hex)).toBeUndefined();
        });
        it('深色使用白字，浅色使用深字', () => {
                expect(foreground('#000000')).toBe('#ffffff');
                expect(foreground('#ffffff')).toBe('#111111');
                expect(foreground('#284b63')).toBe('#ffffff');
                expect(foreground('#ffcc00')).toBe('#111111');
        });
        it('色环从顶部顺时针转动', () => {
                expect(hueFromPoint(0, -1)).toBe(0);
                expect(hueFromPoint(1, 0)).toBe(90);
                expect(hueFromPoint(0, 1)).toBe(180);
                expect(hueFromPoint(-1, 0)).toBe(270);
        });
        it.each([
                { theme: 'unknown' },
                { hue: 360 },
                { hue: Number.NaN },
                { saturation: -1 },
                { lightness: 101 },
        ])('拒绝越界外观 %j', (invalid) => {
                expect(() => parseAppearance({ ...defaultAppearance, ...invalid })).toThrow(
                        '外观颜色或样式无效',
                );
        });
});
