import { PEEK_ITEM_NAMES } from './bindings.ts';
import { markAsPanel } from './elements.ts';
import { watchKeys } from './heldKeys.ts';

// Tooltips only pin when asked to, by a key or a button. Never by themselves, as that gets in the way.

/** Which button pins a tooltip, and lets it go again: the middle one. */
const PIN_BUTTON = 1;

/** Has a tooltip name the key that pins it in its corner, see `[data-pins-by]` in `index.html`. */
export function markAsPinnable(tooltip: HTMLElement): void {
    tooltip.dataset.pinsBy = PEEK_ITEM_NAMES.symbol;
}

/** Calls this for each press of the button that pins, unless it returns false for not taking it. */
export function onPinButton(
    host: HTMLElement | Window,
    take: () => boolean,
    options?: AddEventListenerOptions,
): void {
    // Not a pointer event, as those tell only of the first of several buttons that go down.
    host.addEventListener(
        'mousedown',
        (event) => {
            if ((event as MouseEvent).button !== PIN_BUTTON) return;
            // Browsers would scroll with it.
            event.preventDefault();
            if (take()) event.stopImmediatePropagation();
        },
        options,
    );
}

/** Calls these when the key that keeps tooltips in place goes down and up again. */
export const onPinKey = (onPress: () => void, onRelease: () => void) =>
    watchKeys(PEEK_ITEM_NAMES.codes, { onPress, onRelease });

/** The tooltip of whatever has been made pinnable, for as long as that is on the page. */
const tooltips = new WeakMap<Element, HTMLElement>();
let isWatchingPinKey = false;

/** Keeps the tooltip under the pointer while the key is held. One watcher does for all of them. */
function watchPinKey(): void {
    if (isWatchingPinKey) return;
    isWatchingPinKey = true;
    let locked: HTMLElement[] = [];
    onPinKey(
        () => {
            locked = [...document.querySelectorAll('[data-pinnable]:hover')].flatMap(
                (owner) => tooltips.get(owner) ?? [],
            );
            for (const { dataset } of locked) dataset.locked = dataset.pinned = '';
        },
        () => {
            for (const { dataset } of locked) {
                delete dataset.locked;
                delete dataset.pinned;
            }
            locked = [];
        },
    );
}

/**
 * Lets a tooltip that shows while the pointer is on `owner` be pinned: with the middle button, or for as
 * long as the key is held. Until then it lets the pointer through, so that it never hides or blocks what
 * is under it, such as a monster in a fight. Pinned, it takes the pointer, so that its keywords can be
 * clicked, and it says so with a brighter border. Leaving `owner` and the tooltip unpins it.
 */
export function makePinnable(owner: HTMLElement, tooltip: HTMLElement): void {
    // Clicks on it, once pinned, are for its keywords and never attacks.
    tooltip.dataset.ui = '';
    markAsPanel(tooltip);
    markAsPinnable(tooltip);
    onPinButton(owner, () => {
        if (tooltip.dataset.pinned === undefined) tooltip.dataset.pinned = '';
        else delete tooltip.dataset.pinned;
        return true;
    });
    // While the key is held, it stays wherever the pointer goes.
    owner.dataset.pinnable = '';
    tooltips.set(owner, tooltip);
    watchPinKey();
    // The tooltip is inside its owner, so moving onto it once it is pinned never counts as leaving.
    owner.addEventListener('pointerleave', () => {
        if (tooltip.dataset.locked === undefined) delete tooltip.dataset.pinned;
    });
}
