import type { AffixDef, Rarity } from './affixes.ts';
import { findTier, isUnique, listTiers, RARITIES } from './affixes.ts';
import type { Content } from './content.ts';
import type { Item, RolledAffix } from './items.ts';
import { getPowerFactor } from './powerCurve.ts';
import { getCount } from './stacks.ts';

// What an item is worth. Whatever prices items, or has an amount of worth to drop, asks here.

/** What items of level 1 are worth, in scrap. */
export interface WorthTable {
    /** A common one. */
    base: number;
    /**
     * How many times more an affix makes it worth: the best and the worst that it can roll at the item's level,
     * and one that always rolls the same. Above 1, so that every affix adds something.
     */
    affix: { worst: number; average: number; best: number };
    /** What the effect of a unique adds, whatever its affixes. */
    unique: number;
}

/** What is left free between two tiers, as a share of one, so that the best of one is below the worst of the next. */
const TIER_GAP = 0.2;

/**
 * How well an affix rolled for the level of its item, from 0 to 1: first by its tier, and then within that.
 * Undefined if it couldn't have rolled anything else.
 */
export function getRollQuality(
    def: Pick<AffixDef, 'tiers' | 'grows'>,
    level: number,
    value: number,
): number | undefined {
    const place = (rolled: number) => {
        const { rank, count, tier } = findTier(def, level, rolled) ?? {};
        if (rank === undefined || count === undefined || !tier) return 0;
        const { min, max } = tier;
        const within = max > min ? Math.min(1, Math.max(0, (rolled - min) / (max - min))) : 0.5;
        return count - rank + within * (1 - TIER_GAP);
    };
    const tiers = listTiers(def, level);
    const [best, worst] = [tiers[0], tiers.at(-1)];
    if (!best || !worst || best.max === worst.min) return undefined;
    const [from, to] = [place(worst.min), place(best.max)];
    return (place(value) - from) / (to - from);
}

/** How many times more an affix makes an item of a level worth. One that content lacks counts as average. */
function getAffixFactor(
    affixes: Content['affixes'],
    { worst, average, best }: WorthTable['affix'],
    level: number,
    { id, value }: RolledAffix,
): number {
    const def = affixes?.[id];
    const quality = def && getRollQuality(def, level, value);
    return quality === undefined ? average : worst + (best - worst) * quality;
}

/** The least that an item of a rarity is worth, with as few affixes as it can have, and the worst rolls. */
export const getLeastWorth = ({ base, affix }: WorthTable, rarity: Rarity, level: number): number =>
    base * affix.worst ** RARITIES[rarity].least * getPowerFactor(level);

/**
 * What an item is worth in scrap, not rounded: a common one's worth, times a factor for each of its affixes, and
 * more with its level like its affixes and what can still be made of it. A common one without a level is worth
 * nothing, as that is what players start with. Anything else without one dropped before items had levels, and
 * counts as level 1. Mementos say themselves what they are worth.
 */
export function getItemWorth(
    { trade, items, affixes }: Pick<Content, 'trade' | 'items' | 'affixes'>,
    item: Omit<Item, 'id'>,
): number {
    if (!trade) return 0;
    const def = items?.[item.kind];
    if (def?.memento) return def.memento.worth * getCount(item);
    const { level = 1, affixes: rolled = [] } = item;
    const isSpecial = def !== undefined && isUnique(def);
    if (item.level === undefined && rolled.length === 0 && !isSpecial) return 0;
    const { base, affix, unique } = trade.worth;
    const factor = rolled.reduce(
        (product, one) => product * getAffixFactor(affixes, affix, level, one),
        1,
    );
    return (base * factor + (isSpecial ? unique : 0)) * getPowerFactor(level);
}
