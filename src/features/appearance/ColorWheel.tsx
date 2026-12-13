import { useState, type CSSProperties, type JSX, type PointerEvent } from 'react';
import type { Appearance } from '../../shared/appearance';
import { fromHex, hueFromPoint, toHex } from './color';

export function ColorWheel({
        value,
        onChange,
        onValidityChange,
}: {
        readonly value: Appearance;
        readonly onChange: (value: Appearance) => void;
        readonly onValidityChange: (isInvalid: boolean) => void;
}): JSX.Element {
        const hex = toHex(value);
        const [text, setText] = useState<string>();
        const draft = text ?? hex;
        const isInvalid = fromHex(draft) === undefined;
        const radians = (value.hue * Math.PI) / 180;
        const wheelStyle: CSSProperties & Record<`--${string}`, string> = {
                '--wheel-color': hex,
                '--thumb-x': `${50 + Math.sin(radians) * 42}%`,
                '--thumb-y': `${50 - Math.cos(radians) * 42}%`,
        };
        function updateHue(event: PointerEvent<HTMLDivElement>) {
                const bounds = event.currentTarget.getBoundingClientRect();
                const hue = hueFromPoint(
                        event.clientX - bounds.left - bounds.width / 2,
                        event.clientY - bounds.top - bounds.height / 2,
                );
                onValidityChange(false);
                onChange({ ...value, hue });
                setText(undefined);
        }
        return (
                <div className="color-studio">
                        <div
                                className="color-wheel"
                                role="slider"
                                tabIndex={0}
                                aria-label="色相转盘"
                                aria-valuemin={0}
                                aria-valuemax={359}
                                aria-valuenow={Math.round(value.hue) % 360}
                                aria-valuetext={`${Math.round(value.hue) % 360} 度`}
                                style={wheelStyle}
                                onPointerDown={(event) => {
                                        if (event.button !== 0) return;
                                        event.currentTarget.focus();
                                        event.currentTarget.setPointerCapture(event.pointerId);
                                        updateHue(event);
                                }}
                                onPointerMove={(event) => {
                                        if (event.currentTarget.hasPointerCapture(event.pointerId))
                                                updateHue(event);
                                }}
                                onPointerUp={(event) => {
                                        if (event.currentTarget.hasPointerCapture(event.pointerId))
                                                event.currentTarget.releasePointerCapture(
                                                        event.pointerId,
                                                );
                                }}
                                onKeyDown={(event) => {
                                        const step = event.shiftKey ? 10 : 1;
                                        const delta = ['ArrowRight', 'ArrowUp'].includes(event.key)
                                                ? step
                                                : ['ArrowLeft', 'ArrowDown'].includes(event.key)
                                                  ? -step
                                                  : 0;
                                        if (!delta && event.key !== 'Home' && event.key !== 'End')
                                                return;
                                        event.preventDefault();
                                        onValidityChange(false);
                                        onChange({
                                                ...value,
                                                hue:
                                                        event.key === 'Home'
                                                                ? 0
                                                                : event.key === 'End'
                                                                  ? 359
                                                                  : (value.hue + delta + 360) % 360,
                                        });
                                        setText(undefined);
                                }}
                        >
                                <div className="wheel-center" aria-hidden="true">
                                        <span>你的专属色彩</span>
                                        <strong>{hex.toUpperCase()}</strong>
                                        <small>拖动圆环，探索色彩</small>
                                </div>
                                <span className="wheel-thumb" aria-hidden="true" />
                        </div>
                        <div className="color-controls">
                                <div className="studio-heading">
                                        <span>COLOR STUDIO</span>
                                        <h3>把喜欢的颜色，留在每次搜索。</h3>
                                </div>
                                <label>
                                        饱和度 <output>{Math.round(value.saturation)}%</output>
                                        <input
                                                type="range"
                                                min="0"
                                                max="100"
                                                value={value.saturation}
                                                onChange={(event) => {
                                                        onValidityChange(false);
                                                        onChange({
                                                                ...value,
                                                                saturation: Number(
                                                                        event.target.value,
                                                                ),
                                                        });
                                                        setText(undefined);
                                                }}
                                        />
                                </label>
                                <label>
                                        明度 <output>{Math.round(value.lightness)}%</output>
                                        <input
                                                type="range"
                                                min="0"
                                                max="100"
                                                value={value.lightness}
                                                onChange={(event) => {
                                                        onValidityChange(false);
                                                        onChange({
                                                                ...value,
                                                                lightness: Number(
                                                                        event.target.value,
                                                                ),
                                                        });
                                                        setText(undefined);
                                                }}
                                        />
                                </label>
                                <label className="hex-field">
                                        HEX 颜色
                                        <input
                                                type="text"
                                                value={draft}
                                                maxLength={7}
                                                spellCheck={false}
                                                aria-invalid={isInvalid}
                                                onChange={(event) => {
                                                        setText(event.target.value);
                                                        const color = fromHex(event.target.value);
                                                        onValidityChange(color === undefined);
                                                        if (color) onChange({ ...value, ...color });
                                                }}
                                                onBlur={() => {
                                                        if (!isInvalid) setText(undefined);
                                                }}
                                        />
                                </label>
                                {isInvalid && (
                                        <p role="alert">
                                                请输入完整的六位 HEX 颜色，例如 #284B63。
                                        </p>
                                )}
                                <p>文字明暗随底色自动调整。方向键微调色相，Shift 加速。</p>
                        </div>
                </div>
        );
}
