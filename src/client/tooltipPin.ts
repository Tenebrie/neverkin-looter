import { markAsPanel } from './elements.ts';

/** How long the pointer rests on one thing before its tooltip pins, in milliseconds. */
export const PIN_MS = 600;

/**
 * Pins a tooltip that shows while the pointer is on `owner`, once the pointer has rested there for
 * `PIN_MS`. Until then the tooltip lets the pointer through, so that it never hides or blocks what is
 * under it, such as a monster in a fight. Pinned, it takes the pointer, so that its keywords can be
 * clicked, and it says so with a brighter border. Leaving `owner` and the tooltip unpins it.
 */
export function pinOnRest(owner: HTMLElement, tooltip: HTMLElement): void {
    // Clicks on it, once pinned, are for its keywords and never attacks.
    tooltip.dataset.ui = '';
    markAsPanel(tooltip);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
        clearTimeout(timer);
        timer = setTimeout(() => (tooltip.dataset.pinned = ''), PIN_MS);
    };
    owner.addEventListener('pointerenter', wait);
    // The tooltip is inside its owner, so moving onto it once it is pinned never counts as leaving.
    owner.addEventListener('pointerleave', () => {
        clearTimeout(timer);
        delete tooltip.dataset.pinned;
    });
    // A click that goes through to the game is playing rather than reading, so it waits again.
    owner.addEventListener('pointerdown', ({ target }) => {
        if (
            tooltip.dataset.pinned === undefined &&
            !(target instanceof Node && tooltip.contains(target))
        )
            wait();
    });
}

/**
 * When to pin a tooltip that is drawn by hand, such as the item tooltip, which follows the pointer
 * until it pins. Call `update` whenever the pointer moves and once a frame, with a key for what the
 * pointer is on. `now` is in milliseconds.
 */
export function createRestPin() {
    let on: string | undefined;
    let since = 0;
    let pinned = false;
    return {
        /** Returns whether the tooltip is pinned now. Undefined `key` is nothing to explain. */
        update(key: string | undefined, now: number): boolean {
            if (key !== on) [on, since, pinned] = [key, now, false];
            if (key !== undefined && now - since >= PIN_MS) pinned = true;
            return pinned;
        },
        unpin() {
            [on, pinned] = [undefined, false];
        },
    };
}
