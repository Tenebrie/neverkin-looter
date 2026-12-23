import { createIcon } from './elements.ts';

/** What a shopkeeper thinks of wearing something: that they would put it on, or would love to. */
const LIKES = {
    wears: {
        icon: 'M12 3a3 3 0 0 0-3 3h2a1 1 0 1 1 1.6.8c-.9.6-1.6 1.3-1.6 2.6L2.6 15.600C1.400 16.500 2 18.500 3.500 18.500h17c1.500 0 2.100-2 .9-2.900L13 9.400c0-.4.300-.6.800-1A3 3 0 0 0 12 3zM12 11.200l7 5.300H5z',
        text: 'They’d wear this',
    },
    loves: {
        icon: 'M12 21C5 15.500 2 12.300 2 8.500A5.300 5.300 0 0 1 12 6a5.300 5.300 0 0 1 10 2.500c0 3.800-3 7-10 12.500z',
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
