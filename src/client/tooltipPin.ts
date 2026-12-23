import { isMac, PEEK_ITEM_NAMES } from './bindings.ts';
import { markAsPanel } from './elements.ts';
import { watchKeys } from './heldKeys.ts';

/** How long the pointer rests on one thing before its tooltip pins, in milliseconds. */
export const PIN_MS = 600;

/** Which button pins a tooltip at once, and lets it go again: the middle one. */
const PIN_BUTTON = 1;
/** Many Macs have a trackpad without a middle button, so there it is enough to rest on something. */
const PINS_BY_REST = isMac;

/** Has a tooltip say in its corner how it pins, see `[data-pins-by]` in `index.html`. */
export function markAsPinnable(tooltip: HTMLElement): void {
    tooltip.dataset.pinsBy = PINS_BY_REST ? 'rest' : 'button';
    tooltip.style.setProperty('--pin-time', `${PIN_MS}ms`);
}

/** Starts the ring in its corner over, which fills until it pins. */
export function restartPinMark(tooltip: HTMLElement): void {
    delete tooltip.dataset.pinning;
    // Otherwise the browser takes both changes for none.
    void tooltip.offsetWidth;
    tooltip.dataset.pinning = '';
}

/** Calls this for each press of the button that pins, unless it returns false for not taking it. */
export function onPinButton(
    host: HTMLElement | Window,
    take: () => boolean,
    options?: AddEventListenerOptions,
): void {
    if (PINS_BY_REST) return;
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
 * Pins a tooltip that shows while the pointer is on `owner`: with the middle button, or on a Mac once
 * the pointer has rested there for `PIN_MS`. Until then the tooltip lets the pointer through, so that it never hides or blocks what is
 * under it, such as a monster in a fight. Pinned, it takes the pointer, so that its keywords can be
 * clicked, and it says so with a brighter border. Leaving `owner` and the tooltip unpins it.
 */
export function makePinnable(owner: HTMLElement, tooltip: HTMLElement): void {
    // Clicks on it, once pinned, are for its keywords and never attacks.
    tooltip.dataset.ui = '';
    markAsPanel(tooltip);
    markAsPinnable(tooltip);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
        if (!PINS_BY_REST) return;
        clearTimeout(timer);
        restartPinMark(tooltip);
        timer = setTimeout(() => (tooltip.dataset.pinned = ''), PIN_MS);
    };
    owner.addEventListener('pointerenter', wait);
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
        clearTimeout(timer);
        if (tooltip.dataset.locked === undefined) delete tooltip.dataset.pinned;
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
 * pointer is on. `now` is in milliseconds. Without `byRest`, only `pin` pins it.
 */
export function createRestPin(byRest = PINS_BY_REST) {
    let on: string | undefined;
    let since = 0;
    let pinned = false;
    return {
        /** Returns whether the tooltip is pinned now. Undefined `key` is nothing to explain. */
        update(key: string | undefined, now: number): boolean {
            if (key !== on) [on, since, pinned] = [key, now, false];
            if (byRest && key !== undefined && now - since >= PIN_MS) pinned = true;
            return pinned;
        },
        /** Pins it now, if there is something to explain. */
        pin() {
            pinned = on !== undefined;
        },
        unpin() {
            [on, pinned] = [undefined, false];
        },
    };
}
