import type { WearerState, WornState } from '../sim/affixes.ts';
import { readAffixState } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { Inventory } from '../sim/inventory.ts';
import { getWornItems } from '../sim/inventory.ts';
import { getItemDef } from '../sim/items.ts';
import type { StatLine, StatName } from '../sim/stats.ts';
import { getGearStats, getWeapons, sumStatLines } from '../sim/stats.ts';
import { getDamagePerSecondInTurn } from '../sim/weapons.ts';
import type { Wielder, WornAffix } from '../sim/wornAffixes.ts';
import { getWornState, listWornAffixes } from '../sim/wornAffixes.ts';
import { findStatRank } from './statOrder.ts';

// What would change for someone who wore something else: all that their gear comes to as it is and as it would be, by the
// simulation's own sums, and the difference between the two. No view compares items by itself. `gearChangeText.ts` says
// how each change reads.

/** One thing that would be another. What isn't there before or after is 0. */
export type GearChange = Readonly<
    (
        | {
              /** What the weapons in hand deal in a second, taking turns, without anything else that their wearer has. */
              about: 'damagePerSecond';
          }
        | {
              about: 'stat';
              stat: StatName;
              /** The words around a stat that only counts sometimes, see `AffixCondition.text`. */
              condition?: string;
          }
        | {
              /** Something that an affix does and only its text says. */
              about: 'words';
              describe: (value: number) => string;
          }
        | {
              /** What a unique or an implicit does, by the name of what does it. It is there or not, as 1 or 0. */
              about: 'effect';
              of: string;
          }
    ) & { before: number; after: number }
>;

export interface GearComparison {
    /** What would come off, by its id. */
    readonly comesOff: readonly number[];
    /** In the order in which they are listed. None if all of it comes to the same. */
    readonly changes: readonly GearChange[];
}

const NO_YES = [false, true];
/** Every extreme of what can be true of a wearer from one moment to the next. */
const MOMENTS: readonly Omit<WearerState, keyof WornState>[] = NO_YES.flatMap((isOnLowHealth) =>
    NO_YES.flatMap((isOnFullHealth) =>
        NO_YES.flatMap((isStationary) =>
            NO_YES.flatMap((isMoving) =>
                NO_YES.flatMap((isInGroup) =>
                    [0, Infinity].flatMap((sinceDodge) =>
                        [0, 1].map((bagFilled) => ({
                            ...{ isOnLowHealth, isOnFullHealth, isStationary, isMoving },
                            ...{ isInGroup, sinceDodge, bagFilled },
                        })),
                    ),
                ),
            ),
        ),
    ),
);

/** All that someone's gear comes to. */
interface GearSums {
    damagePerSecond: number;
    stats: Readonly<Record<StatName, number>>;
    /** What only counts sometimes, by the words of its condition. */
    conditional: ReadonlyMap<string, StatLine>;
    /** What only texts describe, by how they read. */
    words: ReadonlyMap<string, { describe: (value: number) => string; value: number }>;
    effects: ReadonlySet<string>;
}

/**
 * The stats that an affix gives only while something holds. What the gear alone decides, such as an empty off hand,
 * always counts or never does, and isn't among those that wait for their moment.
 */
function readConditions(
    { item, id, def, value }: WornAffix,
    worn: WornState,
): { always: StatLine[]; sometimes: { text: string; line: StatLine }[] } {
    const { when, afterDodge, against } = def;
    const sometimes = [afterDodge, against].flatMap((one) =>
        one ? [{ text: one.text, line: one.stats(value) }] : [],
    );
    if (!when) return { always: [], sometimes };
    const state = readAffixState(def, item, id);
    const line = when.stats(value, state);
    const held = MOMENTS.filter((moment) => when.holds({ ...moment, ...worn }, state)).length;
    if (held === MOMENTS.length) return { always: [line], sometimes };
    if (held > 0) sometimes.unshift({ text: when.text, line });
    return { always: [], sometimes };
}

/** What affixes do that only their texts say. Those that read alike add up, unless only the strongest counts. */
function sumWords(content: Content, affixes: readonly WornAffix[]): GearSums['words'] {
    const sums = new Map<string, { describe: (value: number) => string; value: number }>();
    for (const { id, def, value } of affixes) {
        if (!def.describe || content.implicits?.[id]) continue;
        const describe = (amount: number) => def.describe?.(amount) ?? '';
        const key = describe(1);
        const other = sums.get(key)?.value ?? 0;
        const isStrongest = (def.ownBuffs ?? []).some(
            (buff) => content.buffs?.[buff]?.strongestStays,
        );
        sums.set(key, { describe, value: isStrongest ? Math.max(other, value) : other + value });
    }
    return sums;
}

/** The names of what does something beyond numbers: uniques, and implicits that only a text describes. */
function listEffects(
    content: Content,
    wearer: Wielder,
    affixes: readonly WornAffix[],
    worn: WornState,
): Set<string> {
    const items = wearer.inventory ? getWornItems(wearer.inventory) : [];
    const ofUniques = items
        .map(({ kind }) => getItemDef(content, kind))
        .filter((def) => def.effect !== undefined && (def.needs?.(worn) ?? true));
    const ofImplicits = affixes.filter(({ id, def }) => def.describe && content.implicits?.[id]);
    return new Set([
        ...ofUniques.map(({ name }) => name),
        ...ofImplicits.map(({ def }) => def.name),
    ]);
}

function sumGear(content: Content, wearer: Wielder): GearSums {
    const worn = getWornState(content, wearer);
    const affixes = listWornAffixes(content, wearer);
    const read = affixes.map((affix) => readConditions(affix, worn));
    // Those that go by what an affix remembers are the only ones that `getGearStats` leaves to others.
    const remembered = affixes.flatMap(({ item, id, def, value, power }) =>
        def.stats && def.state ? [def.stats(value, readAffixState(def, item, id), power)] : [],
    );
    const lines = Map.groupBy(
        read.flatMap(({ sometimes }) => sometimes),
        ({ text }) => text,
    );
    return {
        damagePerSecond: getDamagePerSecondInTurn(
            getWeapons(content, wearer).map(({ weapon }) => weapon),
        ),
        stats: getGearStats(content, wearer, [
            ...remembered,
            ...read.flatMap(({ always }) => always),
        ]),
        conditional: new Map(
            [...lines].map(([text, all]) => [text, sumStatLines(all.map(({ line }) => line))]),
        ),
        words: sumWords(content, affixes),
        effects: listEffects(content, wearer, affixes, worn),
    };
}

/** More or less than floating point error. */
const isOther = ({ before, after }: GearChange) => Math.abs(after - before) > 1e-6;

const byRank = (one: { stat: StatName }, other: { stat: StatName }) =>
    (findStatRank(one.stat) ?? Infinity) - (findStatRank(other.stat) ?? Infinity) || 0;

const listKeys = <Key>(...maps: readonly { keys(): Iterable<Key> }[]): Key[] => [
    ...new Set(maps.flatMap((one) => [...one.keys()])),
];

/** Every stat that one of two lines has, in the order of the character sheet. */
const compareStats = (before: StatLine, after: StatLine, condition?: string) =>
    [...new Set([...Object.keys(after), ...Object.keys(before)] as StatName[])]
        .map((stat) => ({
            ...{ about: 'stat' as const, stat },
            ...{ before: before[stat] ?? 0, after: after[stat] ?? 0 },
            ...(condition !== undefined && { condition }),
        }))
        .toSorted(byRank);

function compareSums(had: GearSums, has: GearSums): GearChange[] {
    const all: GearChange[] = [
        {
            about: 'damagePerSecond',
            before: had.damagePerSecond,
            after: has.damagePerSecond,
        },
        // Damage, then defence and the rest, as on the character sheet.
        ...compareStats(had.stats, has.stats),
        ...listKeys(has.effects, had.effects).map((of) => ({
            ...{ about: 'effect' as const, of },
            before: Number(had.effects.has(of)),
            after: Number(has.effects.has(of)),
        })),
        ...listKeys(has.conditional, had.conditional)
            .flatMap((text) =>
                compareStats(
                    had.conditional.get(text) ?? {},
                    has.conditional.get(text) ?? {},
                    text,
                ),
            )
            .toSorted(byRank),
        ...listKeys(has.words, had.words).flatMap((key) => {
            const [before, after] = [had.words.get(key), has.words.get(key)];
            const describe = (after ?? before)?.describe;
            return describe
                ? [
                      {
                          ...{ about: 'words' as const, describe },
                          ...{ before: before?.value ?? 0, after: after?.value ?? 0 },
                      },
                  ]
                : [];
        }),
    ];
    return all.filter(isOther);
}

/**
 * What would change for someone if they wore this instead of what they have on: all of it added up, also what stops or
 * starts to work on something that stays. What does nothing for them, such as an affix of another class, isn't in it. Nor is
 * what they align with, of which none is better than another.
 */
export function compareGear(
    content: Content,
    wearer: Wielder,
    worn: Inventory['worn'],
): GearComparison {
    const after: Wielder = { ...wearer, inventory: { bag: [], ...wearer.inventory, worn } };
    const stays = new Set(getWornItems({ bag: [], worn }).map(({ id }) => id));
    const had = wearer.inventory ? getWornItems(wearer.inventory) : [];
    return {
        comesOff: had.flatMap(({ id }) => (stays.has(id) ? [] : [id])),
        changes: compareSums(sumGear(content, wearer), sumGear(content, after)),
    };
}
