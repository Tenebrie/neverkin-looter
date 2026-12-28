import type { Content } from '../sim/content.ts';
import type { IconPath } from '../sim/iconPath.ts';
import { create, createIcon } from './elements.ts';
import type { GearComparison, ItemLine, Sign } from './gearComparison.ts';
import { explainOnHover, getKeyword, getKeywords } from './keywords.ts';

// How tooltips show what `gearComparison.ts` finds. The shape alone says what a sign means, and its colour only
// whether that is good, so that they can be told apart without seeing colours.

const ARROW = 'M12 1.5 L21.5 12 L15.6 12 L15.6 22.5 L8.4 22.5 L8.4 12 L2.5 12 Z';
const PLUS =
    'M8.6 2 L15.4 2 L15.4 8.6 L22 8.6 L22 15.4 L15.4 15.4 L15.4 22 L8.6 22 L8.6 15.4 L2 15.4 L2 8.6 L8.6 8.6 Z';
const MINUS = 'M2 8.6 L22 8.6 L22 15.4 L2 15.4 Z';
/** Two arrows that pass each other. */
const SWAP =
    'M1.5 4.4 L13 4.4 L13 0.8 L22.5 6.2 L13 11.6 L13 8 L1.5 8 Z ' +
    'M22.5 16 L11 16 L11 12.4 L1.5 17.8 L11 23.2 L11 19.6 L22.5 19.6 Z';

/** Each with what it says while the pointer is on it. `turn` is clockwise, in degrees. */
const SIGNS: Readonly<
    Record<Sign, { icon: IconPath; turn?: number; is: 'good' | 'bad' | 'other'; text: string }>
> = {
    better: { icon: ARROW, is: 'good', text: 'More of this than now' },
    worse: { icon: ARROW, turn: 180, is: 'bad', text: 'Less of this than now' },
    higherTier: {
        ...{ icon: ARROW, turn: 45, is: 'good' },
        text: 'Another affix of the same family, of a better tier',
    },
    lowerTier: {
        ...{ icon: ARROW, turn: 135, is: 'bad' },
        text: 'Another affix of the same family, of a worse tier',
    },
    sameTier: {
        ...{ icon: ARROW, turn: 90, is: 'other' },
        text: 'Another affix of the same family, of the same tier',
    },
    extra: { icon: PLUS, is: 'good', text: 'Something extra, and you lose nothing for it' },
    swapped: { icon: SWAP, is: 'other', text: 'You gain one thing and lose another' },
    lost: { icon: MINUS, is: 'bad', text: 'You lose this, and nothing takes its place' },
};

/** The word that explains all of them. */
const KEYWORD = 'Comparing';

export function createSign(content: Content, sign: Sign): HTMLElement {
    const { icon, turn = 0, is, text } = SIGNS[sign];
    const element = document.createElement('span');
    element.className = 'sign';
    element.dataset.sign = sign;
    element.dataset.is = is;
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', text);
    const drawn = createIcon(icon);
    if (turn !== 0) drawn.style.rotate = `${turn}deg`;
    element.append(drawn);
    const keyword = getKeyword(getKeywords(content), KEYWORD);
    if (keyword) explainOnHover(element, keyword, text);
    return element;
}

/** Marks what a sign can be on: a line, or the base stat `stat`. */
export function markForSign(
    element: HTMLElement,
    about: { line: ItemLine } | { stat: string },
): void {
    if ('line' in about) element.dataset.line = about.line;
    else element.dataset.stat = about.stat;
}

/**
 * Puts the signs of one item on its tooltip, in place of those that it had. Without `hasLines`, only the arrows of
 * base stats, which show also while nobody compares.
 */
export function showSigns(
    tooltip: HTMLElement,
    content: Content,
    comparison: GearComparison | undefined,
    itemId: number,
    hasLines: boolean,
): void {
    for (const old of tooltip.querySelectorAll('.sign')) old.remove();
    const ofItem = <T extends { item: { id: number } }>(signs: readonly T[] = []) =>
        signs.filter(({ item }) => item.id === itemId);
    const signs = new Map<string, Sign>([
        ...ofItem(comparison?.stats).map(({ stat, sign }) => [`stat ${stat}`, sign] as const),
        ...(hasLines ? ofItem(comparison?.lines) : []).map(
            ({ line, sign }) => [`line ${line}`, sign] as const,
        ),
    ]);
    if (signs.size === 0) return;
    for (const element of tooltip.querySelectorAll<HTMLElement>('[data-line], [data-stat]')) {
        const { line, stat } = element.dataset;
        const sign = signs.get(line === undefined ? `stat ${stat}` : `line ${line}`);
        if (!sign) continue;
        if (line === undefined) element.append(createSign(content, sign));
        else element.prepend(createSign(content, sign));
    }
}

/** A line of its own with a sign, for what would change about something that has no tooltip open. */
export function createSignedLine(
    host: HTMLElement,
    content: Content,
    { sign, line }: { sign: Sign; line: ItemLine },
): HTMLElement {
    const element = create('signed', host);
    markForSign(element, { line });
    element.append(createSign(content, sign));
    return element;
}
