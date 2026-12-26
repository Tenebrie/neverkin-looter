import { MOVE_KEYS } from '../client/bindings.ts';
import { isTyping } from '../client/input.ts';
import { isBoxOpen, readStep } from '../workshopKit/pageKeys.ts';
import { isField } from '../workshopKit/pageParts.ts';

// Keys that work wherever the focus is: in the page, or in the game in its frame.

/** Puts the character where the pointer is, by `KeyboardEvent.code`. In the game it would lead to a town, which isn't there. */
const TELEPORT_KEY = 'KeyT';

const isShortcut = ({ ctrlKey, metaKey, altKey }: KeyboardEvent) => ctrlKey || metaKey || altKey;

export const isTeleportKey = (event: KeyboardEvent): boolean =>
    event.code === TELEPORT_KEY && !isShortcut(event);

/** The same press for another window, as each only hears of its own. */
const copyKey = (event: KeyboardEvent): KeyboardEvent => {
    const { type, key, code, repeat, ctrlKey, metaKey, altKey, shiftKey } = event;
    return new KeyboardEvent(type, {
        ...{ key, code, repeat, ctrlKey, metaKey, altKey, shiftKey },
        ...{ bubbles: true, cancelable: true },
    });
};

/**
 * In the page: a key that walks gives the game the focus, and walks at once. The game hears of its release by itself then,
 * and forgets what is held when it loses the focus.
 */
export function handMovesToGame(frame: HTMLIFrameElement): void {
    const pass = (event: KeyboardEvent) => {
        const inGame = frame.contentWindow?.document;
        (inGame?.activeElement ?? inGame)?.dispatchEvent(copyKey(event));
    };
    window.addEventListener('keydown', (event) => {
        if (!Object.hasOwn(MOVE_KEYS, event.code) || event.repeat || isShortcut(event)) return;
        if (isField(event.target) || isBoxOpen()) return;
        event.preventDefault();
        frame.contentWindow?.focus();
        pass(event);
    });
    // In case it came up before the focus had moved.
    window.addEventListener('keyup', (event) => {
        if (Object.hasOwn(MOVE_KEYS, event.code)) pass(event);
    });
}

/** In the game: the page's steps and its teleport go there. Call before the game listens. */
export function handPageKeysToPage(): void {
    window.addEventListener(
        'keydown',
        (event) => {
            if (isTyping(event) || !(isTeleportKey(event) || readStep(event))) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            window.parent.dispatchEvent(copyKey(event));
        },
        { capture: true },
    );
}
