import { isTyping } from './input.ts';
import { watchReleases } from './keyReleases.ts';

/** Tells when the first of some keys goes down and when the last comes up, by `KeyboardEvent.code`. */
export function watchKeys(
    codes: readonly string[],
    { onPress, onRelease }: { onPress?: () => void; onRelease?: () => void } = {},
) {
    const held = new Set<string>();
    watchReleases(held, () => {
        if (held.size === 0) onRelease?.();
    });
    window.addEventListener('keydown', (event) => {
        if (!codes.includes(event.code) || isTyping(event)) return;
        held.add(event.code);
        if (held.size === 1 && !event.repeat) onPress?.();
    });
    return {
        get isHeld() {
            return held.size > 0;
        },
    };
}
