import { createIcon } from './elements.ts';

/** A button to sew on, for something that the tailor has yet to see. */
const BUTTON =
    'M12 2.5a9.5 9.5 0 1 0 0 19a9.5 9.5 0 1 0 0-19z' +
    'M9 7.2a1.8 1.8 0 1 1 0 3.6a1.8 1.8 0 1 1 0-3.6z' +
    'M15 7.2a1.8 1.8 0 1 1 0 3.6a1.8 1.8 0 1 1 0-3.6z' +
    'M9 13.2a1.8 1.8 0 1 1 0 3.6a1.8 1.8 0 1 1 0-3.6z' +
    'M15 13.2a1.8 1.8 0 1 1 0 3.6a1.8 1.8 0 1 1 0-3.6z';

/** Marks something whose kind isn't in the player's collection yet. */
export function createMissingMark(): HTMLElement {
    const mark = document.createElement('span');
    mark.className = 'missing-mark';
    mark.append(createIcon(BUTTON));
    return mark;
}

/** The same in words, after the mark. */
export const createMissingText = (): (Node | string)[] => [
    createMissingMark(),
    'Not in your collection',
];
