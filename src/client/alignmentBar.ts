import type { Content } from '../sim/content.ts';
import { findAffixDef } from '../sim/affixes.ts';
import type { Item, ItemDef, RolledAffix } from '../sim/items.ts';
import type { Alignment, DamageMix, DamageType } from '../sim/stats.ts';
import { getWeakShares, sumMixes } from '../sim/stats.ts';
import { create, createDigitIcon, css } from './elements.ts';
import { explainOnHover, getKeyword, getKeywords } from './keywords.ts';
import { getTypeName } from './statText.ts';

// What damage is made of, as a bar. Items and the character sheet share it, so that they compare.

/** Less than this much of the bar is only rounding. */
const NOTHING = 0.001;

/** One piece of the bar. */
export interface AlignmentShare {
    type: DamageType;
    /** Of the whole bar, from 0 to 1. */
    share: number;
    /** Gives way to alignment with any other type. */
    isWeak: boolean;
}

/** The pieces of an alignment. Above 100%, they share the bar. What they leave of it is nobody's. */
export function listShares({ own, weak }: Alignment): AlignmentShare[] {
    const list = (mix: DamageMix, isWeak: boolean) =>
        (Object.entries(mix) as [DamageType, number][])
            .filter(([, share]) => share > 0)
            .map(([type, share]) => ({ type, share, isWeak }));
    const shares = [...list(own, false), ...list(weak, true)];
    const total = Math.max(
        1,
        shares.reduce((sum, { share }) => sum + share, 0),
    );
    return shares.map((one) => ({ ...one, share: one.share / total }));
}

/** Whether two bars look the same. */
export const hasSameShares = (
    one: readonly AlignmentShare[],
    other: readonly AlignmentShare[],
): boolean =>
    one.length === other.length &&
    one.every(({ type, share, isWeak }) =>
        other.some(
            (its) =>
                its.type === type && its.isWeak === isWeak && Math.abs(its.share - share) < NOTHING,
        ),
    );

/** What the affixes of an item align its wearer with. `getValue` is what each comes to. */
export const getAffixTypes = (
    content: Content,
    { affixes = [] }: Item,
    getValue: (rolled: RolledAffix) => number,
): DamageMix =>
    sumMixes(
        affixes.map((rolled) => findAffixDef(content, rolled.id)?.types?.(getValue(rolled)) ?? {}),
    );

/**
 * What an item aligns its wearer with, and what it deals on its own as far as that leaves room, as if it
 * were all they wear, see `listAlignments`.
 */
export function getItemAlignment(
    { types = {}, weakType }: Pick<ItemDef, 'types' | 'weakType'>,
    ofAffixes: DamageMix = {},
): Alignment {
    const room = 1 - Object.values(types).reduce((sum, share) => sum + share, 0);
    const weak = weakType ? getWeakShares({ [weakType]: 1 }, room, ofAffixes) : {};
    return { own: sumMixes([types, ofAffixes]), weak };
}

/**
 * A bar with a piece for each type, as wide as its share, and striped where it is weak. Under each are
 * its icon and its share, or its name if it fills the bar alone. What the shares leave stays empty,
 * and says that this is alignment, as there is no damage beside it that would.
 */
export function createAlignmentBar(
    host: HTMLElement,
    content: Content,
    shares: readonly AlignmentShare[],
): void {
    const keywords = getKeywords(content);
    const element = create('alignment-bar', host);
    const pieces = create('pieces', element);
    const legend = create('legend', element);
    const isAlone = shares.length === 1 && shares[0]!.share > 1 - NOTHING;
    for (const { type, share, isWeak } of shares) {
        const name = getTypeName(content, type);
        const percent = `${Math.round(share * 100)}%`;
        const piece = create('piece', pieces);
        const part = create('part', legend);
        const icon = content.damageTypes?.[type].icon;
        if (icon !== undefined) part.append(createDigitIcon(icon));
        create('text', part, isAlone ? name : percent);
        const keyword = getKeyword(keywords, name);
        for (const one of [piece, part]) {
            one.style.setProperty('--share', `${share}`);
            one.style.setProperty(
                '--main',
                css(content.damageTypes?.[type].theme.main ?? 0xffffff),
            );
            one.classList.toggle('weak', isWeak);
            const kind = isWeak ? '[[Weak Alignment]]' : '[[Alignment]]';
            if (keyword) explainOnHover(one, keyword, `${kind} ${percent}`);
        }
    }
    const left = 1 - shares.reduce((sum, { share }) => sum + share, 0);
    if (left <= NOTHING) return;
    const rest = create('part rest', legend);
    create('text', rest, 'Alignment');
    const keyword = getKeyword(keywords, 'Alignment');
    if (keyword) explainOnHover(rest, keyword);
    for (const one of [create('piece rest', pieces), rest])
        one.style.setProperty('--share', `${left}`);
}
