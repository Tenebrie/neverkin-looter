import { createIcon } from './elements.ts';
import type { PriceText } from './tradeText.ts';

/** A hexagonal nut, as wide as its box, so that whatever is next to it is as close as it looks. */
export function createScrapIcon(): SVGElement {
    const icon = createIcon('M7 3h10l5 9-5 9H7l-5-9zM12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9z');
    icon.setAttribute('viewBox', '2 2 20 20');
    icon.classList.add('scrap-icon');
    return icon;
}

function strikeOut(text: string): HTMLElement {
    const struck = document.createElement('s');
    struck.textContent = text;
    return struck;
}

/** A price with the nut in front of the number. */
export const createPriceText = ({ action, price, fullPrice }: PriceText): (Node | string)[] => [
    ...(action === undefined ? [] : [`${action} `]),
    createScrapIcon(),
    ...(fullPrice === undefined ? [] : [strikeOut(`${fullPrice}`), ' ']),
    `${price} scrap`,
];
