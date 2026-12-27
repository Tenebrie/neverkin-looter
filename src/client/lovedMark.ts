import { createIcon } from './elements.ts';

const HANGER =
    'M12 4.25a3 3 0 0 0-3 3h2a1 1 0 1 1 1.6.8c-.9.6-1.6 1.3-1.6 2.6L2.6 16.85C1.4 17.75 2 19.75 3.5 19.75h17' +
    'c1.5 0 2.1-2 .9-2.9L13 10.65c0-.4.3-.6.8-1A3 3 0 0 0 12 4.25zM12 12.45l7 5.3H5z';

/** Marks something that a shopkeeper would love to wear, which makes for a better shop. */
export function createLovedMark(): HTMLElement {
    const mark = document.createElement('div');
    mark.className = 'loved-mark';
    mark.append(createIcon(HANGER));
    return mark;
}

/** The same in words, after the mark. */
export const createLovedText = (): (Node | string)[] => [
    createLovedMark(),
    'They’d love to wear this',
];
