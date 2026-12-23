import { createIcon } from './elements.ts';

/** What a shopkeeper thinks of wearing something: that they would put it on, or would love to. */
const LIKES = {
    wears: {
        icon: 'M12 4.25a3 3 0 0 0-3 3h2a1 1 0 1 1 1.6.8c-.9.6-1.6 1.3-1.6 2.6L2.6 16.85C1.4 17.75 2 19.75 3.5 19.75h17c1.5 0 2.1-2 .9-2.9L13 10.65c0-.4.3-.6.8-1A3 3 0 0 0 12 4.25zM12 12.45l7 5.3H5z',
        text: 'They’d wear this',
    },
    loves: {
        icon: 'M12 21C5 15.5 2 12.3 2 8.5A5.3 5.3 0 0 1 12 6a5.3 5.3 0 0 1 10 2.5c0 3.8-3 7-10 12.5z',
        text: 'They’d love to wear this',
    },
} as const;

export type Liking = keyof typeof LIKES;

/** A hanger for what they would wear, and a heart for what they would love to. */
export function createLikingIcon(liking: Liking): HTMLElement {
    const mark = document.createElement('div');
    mark.className = 'liking';
    mark.dataset.liking = liking;
    mark.append(createIcon(LIKES[liking].icon));
    return mark;
}

/** The same in words, after the icon. */
export const createLikingText = (liking: Liking): (Node | string)[] => [
    createLikingIcon(liking),
    LIKES[liking].text,
];
