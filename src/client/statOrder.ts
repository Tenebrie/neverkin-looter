import { findAffixDef, readAffixState } from '../sim/affixes.ts';
import type { AffixDef } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { Item, RolledAffix } from '../sim/items.ts';
import type { PointStat } from '../sim/statPoints.ts';
import type { StatLine, StatName } from '../sim/stats.ts';
import { DAMAGE_TYPES, HARMFUL_TYPES, resistanceOf } from '../sim/stats.ts';

// The order of stats on the character sheet, which the affixes of an item follow too.

type SelfNamed = Exclude<StatName, PointStat>;

/** Stats of the sheet's offence that are worth a line only when something gives them. */
export const MORE_OFFENCE: readonly SelfNamed[] = [
    ...DAMAGE_TYPES.map((type) => `${type}Increased` as const),
    ...DAMAGE_TYPES.map((type) => `${type}BuildUp` as const),
    ...HARMFUL_TYPES.map((type) => `${type}Status` as const),
];
/** The same of its defence. */
export const MORE_DEFENCE: readonly SelfNamed[] = [
    'vampirism',
    'evasionCharges',
    'evasionRecovery',
    'evasionThreshold',
    'barrierRetention',
    'naturalHealthRecovery',
    'resourceLimit',
    'resourceRecovery',
    'fortitude',
    'naturalResistanceRecovery',
    'dodgeRecovery',
    'stealth',
];

const ORDER: readonly StatName[] = [
    ...(['attackDamage', 'weaponSpeed', 'spellPower', 'might'] as const),
    ...(['criticalChance', 'precision', 'criticalDamage', 'ferocity', 'haste', 'tempo'] as const),
    ...(['moreDamage', 'areaOfEffect'] as const),
    ...MORE_OFFENCE,
    ...([
        'health',
        'armor',
        'evasion',
        'barrier',
        'healingPower',
        'thorns',
        'movementSpeed',
    ] as const),
    ...MORE_DEFENCE,
    ...HARMFUL_TYPES.map(resistanceOf),
    // Not on the sheet, as they are sentences.
    ...(['strikeOnTarget', 'strikeNearby'] as const),
    ...(['buildUpKept', 'castSlowReduced', 'recentlyLonger', 'stationaryLonger'] as const),
    ...(['fullHealthMargin', 'lowHealthMargin'] as const),
];
const RANKS: ReadonlyMap<StatName, number> = new Map(ORDER.map((stat, rank) => [stat, rank]));

/** Where a stat stands on the sheet. Undefined for one that `ORDER` lacks. */
export const findStatRank = (stat: StatName): number | undefined => RANKS.get(stat);

/** The stats of a line that aren't nothing, in the order of the sheet. */
export const listStats = (line: StatLine): [StatName, number][] =>
    (Object.entries(line) as [StatName, number][])
        .filter(([, value]) => value !== 0)
        .sort(([a], [b]) => (findStatRank(a) ?? ORDER.length) - (findStatRank(b) ?? ORDER.length));

/** Every group of stats that an affix gives, in the order that its lines have. */
export function listStatLines(def: AffixDef, item: Item, { id, value }: RolledAffix): StatLine[] {
    const state = readAffixState(def, item, id);
    return [
        def.stats?.(value, state, 0),
        def.when?.stats(value, state),
        def.afterDodge?.stats(value),
        def.against?.stats(value),
    ].filter((line) => line !== undefined);
}

/** Alignment comes first, as it goes before weak alignment, then what makes something else of the item, then stats, and then what only a text describes. */
function rankAffix(def: AffixDef, item: Item, rolled: RolledAffix): number {
    if (def.types) return -2;
    if (def.alters) return -1;
    const [first] = listStatLines(def, item, rolled).flatMap(listStats);
    return first ? (findStatRank(first[0]) ?? ORDER.length) : ORDER.length;
}

/** The affixes of an item as its tooltip lists them: prefixes and then suffixes, each like the sheet. */
export function sortAffixes(content: Content, item: Item): RolledAffix[] {
    const ranked = (item.affixes ?? []).map((rolled) => {
        const def = findAffixDef(content, rolled.id);
        return {
            rolled,
            isSuffix: def?.kind === 'suffix',
            rank: def ? rankAffix(def, item, rolled) : ORDER.length,
        };
    });
    return ranked
        .sort((a, b) => Number(a.isSuffix) - Number(b.isSuffix) || a.rank - b.rank)
        .map(({ rolled }) => rolled);
}
