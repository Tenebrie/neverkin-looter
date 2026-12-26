import { REPORT } from '../client/bindings.ts';
import { isField, isTypedIn } from './pageParts.ts';
import type { Steps } from './topBar.ts';

// The keys that do the same in every workshop.

type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/** What a key asks for: Ctrl or Cmd with Z, and with Shift and Z or with Y to have it again. */
export function readStep({
    key,
    ctrlKey,
    metaKey,
    altKey,
    shiftKey,
}: KeyPress): 'undo' | 'redo' | undefined {
    if (altKey || !(ctrlKey || metaKey)) return undefined;
    const letter = key.toLowerCase();
    if (letter === 'y') return 'redo';
    if (letter !== 'z') return undefined;
    return shiftKey ? 'redo' : 'undo';
}

/** Whether a box is open that has to be answered or closed first. */
export const isBoxOpen = (): boolean => document.querySelector('dialog:modal') !== null;

/**
 * Undo and redo, `/` for the search if the page has one, and the key that reports a problem in the game. Whatever else a page
 * has keys for is its own.
 */
export function watchPageKeys({
    steps,
    onReport,
}: {
    steps?: Pick<Steps, 'undo' | 'redo'>;
    onReport?: () => void;
}): void {
    window.addEventListener('keydown', (event) => {
        const { target } = event;
        if (event.code === REPORT.code && onReport) {
            event.preventDefault();
            if (!event.repeat) onReport();
            return;
        }
        if (isBoxOpen()) return;
        const step = readStep(event);
        if (step && steps && !isTypedIn(target)) {
            event.preventDefault();
            steps[step]();
            return;
        }
        if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
        const search = document.querySelector<HTMLInputElement>('input[type=search]');
        if (!search || isField(target)) return;
        event.preventDefault();
        search.focus();
        search.select();
    });
}
