import { useEffect, useEffectEvent, type RefObject } from 'react';

export function usePaletteKeyboard(
        paletteRef: RefObject<HTMLElement | null>,
        handleKey: (event: KeyboardEvent) => void,
): void {
        const onKeyboardEvent = useEffectEvent((event: KeyboardEvent) => {
                const palette = paletteRef.current;
                if (!palette || !event.composedPath().includes(palette)) return;
                // Isolate every key, including future bindings, without cancelling text input
                // or native control behavior. Only a matched command cancels its default.
                event.stopImmediatePropagation();
                if (event.type === 'keydown' && !event.isComposing) handleKey(event);
        });
        useEffect(() => {
                const controller = new AbortController();
                for (const type of ['keydown', 'keypress', 'keyup'] as const) {
                        window.addEventListener(
                                type,
                                onKeyboardEvent,
                                {
                                capture: true,
                                signal: controller.signal,
                        }
                        );
                }
                return () => controller.abort();
        }, []);
}
