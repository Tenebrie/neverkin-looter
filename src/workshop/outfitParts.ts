import { createIcon, css } from '../client/elements.ts';
import { getKeyword, getKeywords } from '../client/keywords.ts';
import { getStatName } from '../client/statText.ts';
import type { ImplicitWords, LevelsValue } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import type { StatLine, StatName } from '../sim/stats.ts';
import { make } from '../workshopKit/pageParts.ts';
import { outfits } from '../content/allOutfits.ts';
import { readPlain } from './lineWording.ts';
import { shareStats } from './outfitMeasures.ts';

// What the list of outfits and the page of each have in common.

/** Levels where there is little room, such as `1–7` or `8+`. */
export const formatLevels = ({ from, to }: LevelsValue): string =>
    to === undefined ? `${from}+` : `${from}–${to}`;

/** What a piece is called after its outfit's name, or all of its name once the draft has another. */
export function getPieceName(content: Content, outfit: string, kind: string): string {
    const name = content.items?.[kind]?.name ?? kind;
    const whole = Object.hasOwn(outfits, outfit)
        ? `${outfits[outfit as keyof typeof outfits].name} `
        : '';
    return name.startsWith(whole) ? name.slice(whole.length) : name;
}

/** How much of the outfit an implicit needs, where there is little room. */
export const formatNeeds = ({ pieces }: Pick<ImplicitWords, 'pieces'>): string =>
    pieces === 1 ? 'by itself' : `${pieces} pieces`;

/** An implicit on one line, without its marks. */
export const readImplicitPlain = ({ text }: Pick<ImplicitWords, 'text'>): string =>
    readPlain(text.trim()).replaceAll('\n', ' · ');

/** A stat as its icon, in the colour that it has in tooltips. */
export function makeStatIcon(content: Content, stat: StatName): HTMLElement {
    const icon = make('span', { className: 'stat-icon' });
    const keyword = getKeyword(getKeywords(content), getStatName(content, stat));
    const color = keyword?.iconColor ?? keyword?.color;
    if (color !== undefined) icon.style.setProperty('--stat', css(color));
    if (keyword?.icon !== undefined) icon.append(createIcon(keyword.icon));
    return icon;
}

/** Stats as a bar of shares, each as wide as what it is worth, in the colours that they have in tooltips. */
export function makeStatBar(content: Content, stats: StatLine): HTMLElement {
    const parts = shareStats(content, stats).map(({ stat, name, text, share }) => {
        const percent = `${Math.round(share * 100)}%`;
        const icon = makeStatIcon(content, stat);
        const part = make(
            'span',
            { className: 'part', title: `${name} ${text}, ${percent} of what all are worth` },
            icon,
            make('b', {}, text),
            make('span', { className: 'about' }, `(${percent})`),
        );
        part.style.setProperty('--stat', icon.style.getPropertyValue('--stat'));
        part.style.flexGrow = `${share}`;
        return part;
    });
    return make('div', { className: 'stat-bar' }, ...parts);
}
