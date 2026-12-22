import { isTyping } from './input.ts';

/** Tells when the first of some keys goes down and when the last comes up, by `KeyboardEvent.code`. */
export function watchKeys(
    codes: readonly string[],
    { onPress, onRelease }: { onPress?: () => void; onRelease?: () => void } = {},
) {
    const held = new Set<string>();
    const release = (forget: () => void) => {
        const wasHeld = held.size > 0;
        forget();
        if (wasHeld && held.size === 0) onRelease?.();
    };
    window.addEventListener('keydown', (event) => {
        if (!codes.includes(event.code) || isTyping(event)) return;
        held.add(event.code);
        if (held.size === 1 && !event.repeat) onPress?.();
    });
    window.addEventListener('keyup', ({ code }) => release(() => held.delete(code)));
    // Nobody tells of keys that come up while the window is away.
    window.addEventListener('blur', () => release(() => held.clear()));
    return {
        get isHeld() {
            return held.size > 0;
        },
    };
}
