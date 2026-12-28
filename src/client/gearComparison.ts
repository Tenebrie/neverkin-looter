import type { AffixDef, WearerState, WornState } from '../sim/affixes.ts';
import {
    countTiersBelowBest,
    findWornEffect,
    isSameFamily,
    readAffixState,
} from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { Inventory } from '../sim/inventory.ts';
import { getWornItems } from '../sim/inventory.ts';
import type { Item } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import type { StatName } from '../sim/stats.ts';
import { findWeaponInHand } from '../sim/stats.ts';
import { getDamagePerSecond } from '../sim/weapons.ts';
import type { Wielder } from '../sim/wornAffixes.ts';
import { getWornState, listWornAffixes } from '../sim/wornAffixes.ts';

// What someone would gain and lose by wearing something else, as signs for what tooltips say about items. It draws
// nothing, see `comparisonSigns.ts`, and leaves the judgement to the player: there is no score.

/** What would become of something that an item does. */
export type Sign =
    /** The same, and more or less of it. */
    | 'better'
    | 'worse'
    /** Another affix of the same family. */
    | 'higherTier'
    | 'lowerTier'
    | 'sameTier'
    /** Gained, and nothing is lost for it. */
    | 'extra'
    /** Gained while something else is lost, or the other way round. */
    | 'swapped'
    /** Lost, and nothing is gained for it. */
    | 'lost';

/** What an item says about itself that can have a sign, apart from its base stats. */
export type ItemLine = `affix:${string}` | `implicit:${string}` | 'pellets' | 'paired' | 'effect';

/** A number that an item has before its affixes. Those of a weapon aren't stats of whoever holds it. */
export type BaseStatKey = StatName | 'weaponDamage' | 'attackSpeed' | 'damagePerSecond';

export type LineSign = {
    readonly item: Item;
    readonly line: ItemLine;
    readonly sign: Sign;
    /** What an affix or implicit comes to where it works, and the Affix Power in that. */
    readonly value: number;
    readonly power: number;
};

export interface StatSign {
    readonly item: Item;
    readonly stat: BaseStatKey;
    readonly sign: 'better' | 'worse';
}

export interface GearComparison {
    /** What would come off, by its id. */
    readonly comesOff: readonly number[];
    readonly lines: readonly LineSign[];
    readonly stats: readonly StatSign[];
}

type Worn = Inventory['worn'];

/** Something that worn items do for whoever wears them. */
interface Effect extends Omit<LineSign, 'sign'> {
    /** Those with the same one are the same to a player, and add up. */
    same: string;
    affix?: AffixDef;
}

const isAffix = (def: object): def is AffixDef => 'family' in def;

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
const WORN_STATES: readonly WornState[] = NO_YES.flatMap((isSingleWielding) =>
    NO_YES.map((isUnarmed) => ({ isSingleWielding, isUnarmed })),
);

/**
 * Whether what someone wears keeps a condition from ever holding, such as a second weapon for one that wants an empty
 * hand. One that only waits for its moment, such as low health, isn't ruled out.
 */
function isRuledOut(content: Content, worn: WornState, item: Item, id: string): boolean {
    const def = findWornEffect(content, id);
    const { when } = def ?? {};
    if (!def || !when) return false;
    const state = readAffixState(def, item, id);
    const canHold = (one: WornState) =>
        MOMENTS.some((moment) => when.holds({ ...moment, ...one }, state));
    return !canHold(worn) && WORN_STATES.some(canHold);
}

/** All that works for someone who wears this, apart from base stats. */
function listEffects(content: Content, wearer: Wielder): Effect[] {
    const { inventory } = wearer;
    if (!inventory) return [];
    const worn = getWornState(content, wearer);
    const ofAffixes = listWornAffixes(content, wearer)
        .filter(({ item, id }) => !isRuledOut(content, worn, item, id))
        .map(({ item, id, def, value, power }): Effect => {
            const amount = { item, value, power };
            if (!isAffix(def)) return { ...amount, line: `implicit:${id}`, same: `implicit:${id}` };
            // One for two hands gives more than its namesake for one, and is another affix only in the code.
            const same = ['affix', def.kind, def.family, def.name].join(':');
            return { ...amount, line: `affix:${id}`, same, affix: def };
        });
    const ofKinds = getWornItems(inventory).flatMap((item): Effect[] => {
        const def = getItemDef(content, item.kind);
        const pellets = findWeaponInHand(content, wearer, item)?.pellets;
        const works = def.effect !== undefined && (def.needs?.(worn) ?? true);
        return [
            ...(pellets
                ? [
                      {
                          ...({ item, line: 'pellets', same: 'pellets', power: 0 } as const),
                          value: pellets.count * (1 - pellets.less),
                      },
                  ]
                : []),
            ...(works
                ? [
                      {
                          ...{ item, value: 1, power: 0 },
                          line: 'effect',
                          same: `effect:${item.kind}`,
                      } as const,
                  ]
                : []),
        ];
    });
    return [...ofAffixes, ...ofKinds];
}

/** How much of its damage a weapon that wants the other hand empty has left. */
const getShareInHand = (content: Content, wearer: Wielder, item: Item): number =>
    getWornState(content, wearer).isSingleWielding
        ? 1
        : (getItemDef(content, item.kind).weapon?.pairedShare ?? 1);

const signOf = ({ item, line, value, power }: Effect, sign: Sign): LineSign => ({
    ...{ item, line, value, power },
    sign,
});

/** More or less of the same, or nothing if it is as much. Absorbs floating point error. */
function compareAmounts(before: number, after: number): 'better' | 'worse' | undefined {
    const more = after - before;
    if (Math.abs(more) < 1e-6) return undefined;
    return more > 0 ? 'better' : 'worse';
}

const sum = (numbers: readonly number[]) => numbers.reduce((total, one) => total + one, 0);

/** Alignment and elements are a matter of taste: none is better than another, nor is more of one. */
const isElement = ({ affix }: Effect): boolean =>
    affix?.types !== undefined || affix?.alters?.weakType !== undefined;

/** How many tiers an affix is below the best that either of two items could have. */
function rankRoll({ affix, item, line }: Effect, level: number): number | undefined {
    const rolled = item.affixes?.find(({ id }) => line === `affix:${id}`);
    return affix && rolled && countTiersBelowBest(affix, level, rolled.value);
}

/** The signs of an affix that takes the place of another one of its family. */
function compareFamily(gone: Effect, come: Effect): LineSign[] {
    if (isElement(gone) || isElement(come))
        return [signOf(gone, 'swapped'), signOf(come, 'swapped')];
    const level = Math.max(gone.item.level ?? 1, come.item.level ?? 1);
    const [before, now] = [rankRoll(gone, level), rankRoll(come, level)];
    if (before === undefined || now === undefined || before === now)
        return [signOf(come, 'sameTier')];
    return [signOf(come, now < before ? 'higherTier' : 'lowerTier')];
}

/** The signs of all that isn't a base stat, on what would come, go or stay. */
function compareEffects(content: Content, before: Wielder, after: Wielder): LineSign[] {
    const [had, has] = [listEffects(content, before), listEffects(content, after)];
    const signs: LineSign[] = [];
    /** What the other list has of the same item. */
    const findOwn = (list: readonly Effect[], { item, line }: Effect) =>
        list.find((one) => one.item.id === item.id && one.line === line);
    // What stays on can still come to something else, such as with less Affix Power.
    for (const now of has) {
        const sign = compareAmounts(findOwn(had, now)?.value ?? now.value, now.value);
        if (sign && !isElement(now)) signs.push(signOf(now, sign));
    }
    let gone = had.filter((one) => !findOwn(has, one));
    let come = has.filter((one) => !findOwn(had, one));
    // The same affix, also several of it, as two weapons could each have one that a two-handed one has too.
    for (const same of new Set(come.map((one) => one.same))) {
        const [theirs, ours] = [gone, come].map((list) => list.filter((one) => one.same === same));
        if (!theirs || !ours || theirs.length === 0) continue;
        const sign = compareAmounts(
            sum(theirs.map(({ value }) => value)),
            sum(ours.map(({ value }) => value)),
        );
        if (sign)
            signs.push(...ours.filter((one) => !isElement(one)).map((one) => signOf(one, sign)));
        gone = gone.filter((one) => one.same !== same);
        come = come.filter((one) => one.same !== same);
    }
    for (const one of [...come]) {
        const { affix } = one;
        const other = gone.find((its) => affix && its.affix && isSameFamily(affix, its.affix));
        if (!other) continue;
        signs.push(...compareFamily(other, one));
        gone = gone.filter((its) => its !== other);
        come = come.filter((its) => its !== one);
    }
    // With some lost and others gained, nobody can say which of them is extra. But no affix takes the place of what an
    // item always does, such as the implicit of an outfit, nor the other way round.
    const isOfAffix = ({ affix }: Effect) => affix !== undefined;
    const isSwapped = (one: Effect, others: readonly Effect[]) =>
        others.some((other) => isOfAffix(other) === isOfAffix(one));
    return [
        ...signs,
        ...gone.map((one) => signOf(one, isSwapped(one, come) ? 'swapped' : 'lost')),
        ...come.map((one) => signOf(one, isSwapped(one, gone) ? 'swapped' : 'extra')),
    ];
}

type StayingSign = { readonly line: 'paired'; readonly sign: StatSign['sign'] };

/** Weapons that want the other hand empty and stay on, whose damage would change. */
const compareStayingWeapons = (
    content: Content,
    before: Wielder,
    after: Wielder,
): (LineSign & StayingSign)[] =>
    getWornItems(after.inventory ?? { bag: [], worn: {} }).flatMap((item) => {
        if (!findWeaponInHand(content, before, item)) return [];
        const value = getShareInHand(content, after, item);
        const sign = compareAmounts(getShareInHand(content, before, item), value);
        return sign ? [{ item, line: 'paired' as const, sign, value, power: 0 }] : [];
    });

/**
 * The base stats of some items together. Weapons take turns, so what they deal and how fast they are is their
 * average, and everything else adds up.
 */
function sumBaseStats(
    content: Content,
    wearer: Wielder,
    items: readonly Item[],
): Map<BaseStatKey, number> {
    const sums = new Map<BaseStatKey, number>();
    for (const { kind } of items)
        for (const [stat, value] of Object.entries(getItemDef(content, kind).stats ?? {}) as [
            StatName,
            number,
        ][])
            if (value !== 0) sums.set(stat, (sums.get(stat) ?? 0) + value);
    const weapons = items.flatMap((item) => findWeaponInHand(content, wearer, item) ?? []);
    if (weapons.length === 0) return sums;
    const average = (numbers: readonly number[]) => sum(numbers) / numbers.length;
    sums.set('weaponDamage', average(weapons.map(({ damage }) => (damage.min + damage.max) / 2)));
    sums.set('attackSpeed', average(weapons.map(({ speed = 1 }) => speed)));
    sums.set('damagePerSecond', average(weapons.map(getDamagePerSecond)));
    return sums;
}

/**
 * The arrows of base stats, by the same logic as for affixes: one that both sides have compares, and one that only one
 * side has is a gain or a loss, unless another took its place, such as armor that of a barrier.
 */
function compareBaseStats(
    content: Content,
    [before, gone]: readonly [Wielder, readonly Item[]],
    [after, come]: readonly [Wielder, readonly Item[]],
): StatSign[] {
    const had = sumBaseStats(content, before, gone);
    const has = sumBaseStats(content, after, come);
    const isGainOnly = [...had.keys()].every((stat) => has.has(stat));
    const isLossOnly = [...has.keys()].every((stat) => had.has(stat));
    const signAll = (items: readonly Item[], stat: BaseStatKey, sign: StatSign['sign']) =>
        items.map((item) => ({ item, stat, sign }));
    return [
        ...[...has].flatMap(([stat, value]) => {
            const other = had.get(stat);
            if (other === undefined && !isGainOnly) return [];
            const sign = compareAmounts(other ?? 0, value);
            return sign ? signAll(come, stat, sign) : [];
        }),
        ...[...had.keys()]
            .filter((stat) => isLossOnly && !has.has(stat))
            .flatMap((stat) => signAll(gone, stat, 'worse')),
    ];
}

/** The numbers of a weapon that change along with what the other hand leaves it, see `compareStayingWeapons`. */
const DAMAGE_STATS = ['weaponDamage', 'damagePerSecond'] as const;

/**
 * What would change for someone if they wore this instead of what they have on: all of it, also what stops or starts to
 * work on something that stays. What does nothing for them, such as an affix of another class, has no sign on either
 * side, and nor has what stays as it is.
 */
export function compareGear(content: Content, wearer: Wielder, worn: Worn): GearComparison {
    const before: Wielder = wearer;
    const after: Wielder = { ...wearer, inventory: { bag: [], ...wearer.inventory, worn } };
    const [had, has] = [before, after].map(({ inventory }) =>
        inventory ? getWornItems(inventory) : [],
    ) as [Item[], Item[]];
    const without = (items: readonly Item[], others: readonly Item[]) =>
        items.filter(({ id }) => !others.some((other) => other.id === id));
    const [gone, come] = [without(had, has), without(has, had)];
    const staying = compareStayingWeapons(content, before, after);
    return {
        comesOff: gone.map(({ id }) => id),
        lines: [...compareEffects(content, before, after), ...staying],
        stats: [
            ...compareBaseStats(content, [before, gone], [after, come]),
            ...staying.flatMap(({ item, sign }) =>
                DAMAGE_STATS.map((stat) => ({ item, stat, sign })),
            ),
        ],
    };
}
