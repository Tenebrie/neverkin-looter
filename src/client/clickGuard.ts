import { isPanelLike } from './elements.ts';

/** Within this long, and this close, a second press was meant for what the first one was on. */
const DOUBLE_CLICK_MS = 500;
const SAME_SPOT = 6;

/** Whether one is the other drawn anew, as lists do when something in them changes. */
const isSameButton = (a: Element, b: Element | null) =>
    a.className === b?.className && a.textContent === b.textContent;

/**
 * Drops the second click of a double click, if the first one was on a button that has gone since. It
 * would land on whatever has come up in its place, such as another button, or an enemy. Names of items
 * on the ground don't count, as an attack may well follow a pickup.
 *
 * Create it before whatever else listens to the mouse.
 */
export function guardDoubleClicks(): void {
    let last: { button: Element | null; at: number; x: number; y: number } | undefined;
    let isDropping = false;
    const drop = (event: MouseEvent) => {
        event.stopImmediatePropagation();
        event.preventDefault();
    };
    // `pointerdown` comes before `mousedown`, and both have to be dropped.
    window.addEventListener(
        'pointerdown',
        (event) => {
            const { target, clientX: x, clientY: y, timeStamp: at } = event;
            const button =
                isPanelLike(target) && target instanceof Element ? target.closest('button') : null;
            const isAgain =
                last !== undefined &&
                at - last.at < DOUBLE_CLICK_MS &&
                Math.hypot(x - last.x, y - last.y) <= SAME_SPOT;
            isDropping =
                isAgain &&
                last?.button?.checkVisibility() === false &&
                !isSameButton(last.button, button);
            if (isDropping) {
                // A third one is as little meant for what is there now.
                if (last) last.at = at;
                drop(event);
                return;
            }
            last = { button, at, x, y };
        },
        { capture: true },
    );
    for (const type of ['mousedown', 'click', 'dblclick'] as const)
        window.addEventListener(
            type,
            (event) => {
                // Without a pointer, a click comes from a key.
                if (isDropping && event.detail > 0) drop(event);
            },
            { capture: true },
        );
}
