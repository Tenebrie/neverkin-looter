import type { AffixDef } from './affixes.ts';
import {
    findAffixDef,
    findTier,
    getAffixDef,
    getAlteredDef,
    getRarityFor,
    getRollRange,
    listRollable,
    RARITIES,
    rollValue,
    withRareName,
} from './affixes.ts';
import type { Content } from './content.ts';
import type { Inventory, ItemAction } from './inventory.ts';
import { getWornItems } from './inventory.ts';
import type { Item, RolledAffix } from './items.ts';
import { getItemDef } from './items.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import { takeFromStack } from './stacks.ts';

// Mementos are items that are used up on others. Each says in content what could come of it, with the
// `list` functions here. Clients work that out too, to show it, and the server rolls what does.

/** Absorbs floating point error. */
const TINY = 1e-9;

export type CraftAction = Extract<ItemAction, { type: 'craft' }>;

/** An affix that has yet to roll its value. */
export interface UnrolledAffix {
    readonly id: string;
    /** The tier it rolls in, 1 for the best. Without one it rolls that too, as on an item that drops. */
    readonly tier?: number;
    readonly value?: never;
}

/** One thing that could come of a memento: all affixes of the item then. Those that stay are the same objects. */
export interface Possibility {
    /** How likely it is, next to the others. */
    weight: number;
    affixes: readonly (RolledAffix | UnrolledAffix)[];
}

/** An item that is used up on another. Those of a kind are all alike, and lie in stacks. */
export type MementoDef = {
    /** How many lie on top of each other at most. */
    stack: number;
    /** What one is worth in scrap, at any level, see `getItemWorth`. */
    worth: number;
    /** How often it drops, as a weight next to other mementos, see `LootRank`. */
    drop: number;
    /** The level of the rift from which on it drops, so that nobody finds it long before it is of use. */
    dropsFrom: number;
    sound: 'wind' | 'gain' | 'shake';
} & (
    | {
          /** The player only picks the item. */
          picks: 'item';
          /** What could come of it. Nothing where it can't be used. */
          plan(content: Content, item: Item): Possibility[];
      }
    | {
          /** The player also picks one of its affixes. */
          picks: 'affix';
          plan(content: Content, item: Item, affix: RolledAffix): Possibility[];
      }
);

/** The item's affixes with another in the place of one. */
const swapAffix = (
    item: Item,
    old: RolledAffix,
    made: RolledAffix | UnrolledAffix,
): Possibility['affixes'] => (item.affixes ?? []).map((one) => (one === old ? made : one));

const without = (item: Item, affix: RolledAffix): Item => ({
    ...item,
    affixes: (item.affixes ?? []).filter((one) => one !== affix),
});

/**
 * The family of one of an item's affixes as a wheel: every member that could be there instead, with that
 * affix itself among them, in the order that content lists them. Members that the item can't roll aren't on it.
 * What the affix itself makes of the item doesn't count, as it goes. So the wheel is the same from each of its
 * members, and one always gets back to where one was.
 */
function listWheel(content: Content, item: Item, rolled: RolledAffix): UnrolledAffix[] {
    const { id } = rolled;
    const current = findAffixDef(content, id);
    if (!current) return [];
    const altered = getAlteredDef(content, without(item, rolled));
    const able = new Set(listRollable(content, altered).map(([one]) => one));
    return Object.entries(content.affixes ?? {}).flatMap(([one, affix]) => {
        const isMember = affix.family === current.family && affix.kind === current.kind;
        if (!isMember || !getRollRange(affix, item.level ?? 1)) return [];
        return one === id || able.has(one) ? [{ id: one }] : [];
    });
}

/**
 * What an affix can turn into within its family. `weigh` says how likely it is to go so many steps ahead on
 * its wheel. That has `size` places, and `steps` goes from 1, the next one, to `size - 1`, the one before.
 */
export function listTurns(
    content: Content,
    item: Item,
    affix: RolledAffix,
    weigh: (steps: number, size: number) => number,
): Possibility[] {
    const wheel = listWheel(content, item, affix);
    const at = wheel.findIndex((one) => one.id === affix.id);
    return wheel.flatMap((one, index) => {
        const steps = (index - at + wheel.length) % wheel.length;
        const weight = steps === 0 ? 0 : weigh(steps, wheel.length);
        return weight > 0 ? [{ weight, affixes: swapAffix(item, affix, one) }] : [];
    });
}

/**
 * What raises an affix by one tier, where it rolls as well as it did, and never lower than it was. Where all
 * rolls are the same, there is no telling how well it did, so it rolls anew. Nothing for one that is in its
 * best tier already.
 */
export function listRaises(content: Content, item: Item, affix: RolledAffix): Possibility[] {
    const def = findAffixDef(content, affix.id);
    const { rank = 1 } = (def && findTier(def, item.level ?? 1, affix.value)) ?? {};
    if (!def || rank === 1) return [];
    const { id, value } = affix;
    const share = getRollShare(content, item, affix);
    const range = getRollRange(def, item.level ?? 1, rank - 1);
    const made =
        share === undefined || !range
            ? { id, tier: rank - 1 }
            : {
                  id,
                  value: Math.max(value, Math.round(range.min + share * (range.max - range.min))),
              };
    return [{ weight: 1, affixes: swapAffix(item, affix, made) }];
}

/**
 * Every affix that an item has room for besides its own, by the same rules as when it drops: one of each
 * family, no more of a kind than its rarity then allows, and one that is guaranteed before any other. What the
 * item should always have but lacks comes before all of them.
 * Families are equally likely, and so are the members of each.
 */
function listAllowed(
    content: Content,
    { kind, level = 1, affixes = [] }: Item,
): (UnrolledAffix & { weight: number })[] {
    if (affixes.length >= RARITIES.legendary.most) return [];
    const { ofEach } = RARITIES[getRarityFor(affixes.length + 1)];
    const own = affixes.flatMap(({ id }) => findAffixDef(content, id) ?? []);
    const isSame = (a: AffixDef, b: AffixDef) => a.family === b.family && a.kind === b.kind;
    const free = listRollable(content, getAlteredDef(content, { kind, affixes })).flatMap(
        ([id, affix]) => {
            const hasRoom = own.filter((one) => one.kind === affix.kind).length < ofEach;
            const isNew = own.every((one) => one.family !== affix.family);
            const rolls = getRollRange(affix, level) !== undefined;
            return rolls && hasRoom && isNew ? [{ id, affix }] : [];
        },
    );
    const { inherent = [] } = getItemDef(content, kind);
    const missing = free.filter(({ id }) => inherent.includes(id));
    const guaranteed = own.some((one) => one.guaranteed)
        ? []
        : free.filter(({ affix }) => affix.guaranteed);
    const allowed = [missing, guaranteed].find((some) => some.length > 0) ?? free;
    return allowed.map(({ id, affix }) => ({
        id,
        weight: 1 / allowed.filter((other) => isSame(other.affix, affix)).length,
    }));
}

/** What an item could have one more of. */
export const listAdditions = (content: Content, item: Item): Possibility[] =>
    listAllowed(content, item).map(({ weight, ...made }) => ({
        weight,
        affixes: [...(item.affixes ?? []), made],
    }));

/**
 * What an item could have instead of one of its affixes, of any family, but never the same again. A prefix stays
 * a prefix, and a suffix a suffix.
 */
export function listReplacements(content: Content, item: Item, affix: RolledAffix): Possibility[] {
    const kindOf = (id: string) => findAffixDef(content, id)?.kind;
    return listAllowed(content, without(item, affix)).flatMap(({ weight, ...made }) =>
        made.id === affix.id || kindOf(made.id) !== kindOf(affix.id)
            ? []
            : [{ weight, affixes: swapAffix(item, affix, made) }],
    );
}

/** What an affix rolls between on an item, in the tier that it has. */
function getLimits(content: Content, { level = 1 }: Item, { id, value }: RolledAffix) {
    const affix = findAffixDef(content, id);
    return affix && findTier(affix, level, value)?.tier;
}

/** How well an affix rolled within its tier, from 0 to 1, or undefined for one that always rolls the same. */
export function getRollShare(
    content: Content,
    item: Item,
    rolled: RolledAffix,
): number | undefined {
    const limits = getLimits(content, item, rolled);
    if (!limits || limits.max === limits.min) return undefined;
    const share = (rolled.value - limits.min) / (limits.max - limits.min);
    return Math.min(1, Math.max(0, share));
}

/**
 * An affix as it would be if it had rolled so well within its tier, or as close below that as its values allow. Never better, or
 * levelling back and forth between affixes with few values would climb to the top. The same object, if that
 * changes nothing.
 */
export function rollAt(
    content: Content,
    item: Item,
    rolled: RolledAffix,
    share: number,
): RolledAffix {
    const limits = getLimits(content, item, rolled);
    if (!limits || limits.max === limits.min) return rolled;
    const { min, max } = limits;
    const value = min + Math.floor(share * (max - min) + TINY);
    return value === rolled.value ? rolled : { ...rolled, value };
}

/** What using a memento can come to, and how likely that is, from 0 to 1. */
export interface CraftOutcome extends Pick<Possibility, 'affixes'> {
    chance: number;
}

/**
 * What using one of these on an item can come to, or on an affix for those that pick one. Nothing if it
 * can't be used on it.
 */
export function listOutcomes(
    content: Content,
    tool: Pick<Item, 'kind'>,
    item: Item,
    id: string | null,
): CraftOutcome[] {
    const { memento } = getItemDef(content, tool.kind);
    // Nobody wears mementos, so there is nothing to change about them.
    if (!memento || getItemDef(content, item.kind).memento) return [];
    const { inherent = [] } = getItemDef(content, item.kind);
    if (id !== null && inherent.includes(id)) return [];
    const affix = item.affixes?.find((one) => one.id === id);
    if ((memento.picks === 'affix') !== (affix !== undefined) || (id !== null && !affix)) return [];
    const planned =
        memento.picks === 'item'
            ? memento.plan(content, item)
            : affix
              ? memento.plan(content, item, affix)
              : [];
    const keeps = inherent.filter((one) => item.affixes?.some((own) => own.id === one));
    const possible = planned.filter(({ affixes }) =>
        keeps.every((one) => affixes.some((left) => left.id === one)),
    );
    const total = possible.reduce((sum, { weight }) => sum + weight, 0);
    return possible.map(({ weight, affixes }) => ({ affixes, chance: weight / total }));
}

/** Whether there is anything about an item that this could be used on. */
export const canCraft = (content: Content, tool: Pick<Item, 'kind'>, item: Item): boolean =>
    [null, ...(item.affixes ?? []).map(({ id }) => id)].some(
        (id) => listOutcomes(content, tool, item, id).length > 0,
    );

/** What someone uses, and on what. Both are carried, and what it is used on may be worn. */
function findParts(inventory: Inventory, { tool, item }: CraftAction) {
    const used = inventory.bag.find((one) => one.item.id === tool)?.item;
    const target = [...inventory.bag.map((one) => one.item), ...getWornItems(inventory)].find(
        ({ id }) => id === item,
    );
    return used && target ? { used, target } : undefined;
}

/** Whether this could be done, whatever came of it. */
export function isCraftable(content: Content, inventory: Inventory, action: CraftAction): boolean {
    const parts = findParts(inventory, action);
    if (!parts) return false;
    return listOutcomes(content, parts.used, parts.target, action.affix).length > 0;
}

/** An item with these affixes instead. What those that are gone remembered is gone too. */
function withAffixes(
    content: Content,
    { state, ...item }: Item,
    affixes: readonly RolledAffix[],
): Item {
    const { implicit } = getItemDef(content, item.kind);
    const kept = new Set([...(implicit ? [implicit] : []), ...affixes].map(({ id }) => id));
    const remembered = Object.fromEntries(
        Object.entries(state?.affixes ?? {}).filter(([id]) => kept.has(id)),
    );
    return {
        ...{ ...item, affixes },
        ...(state && { state: { version: state.version + 1, affixes: remembered } }),
    };
}

/** What someone carries after using a memento up, and its kind, or undefined if it can't be used there. */
export function craft(
    content: Content,
    rng: Rng,
    inventory: Inventory,
    action: CraftAction,
): { inventory: Inventory; used: string } | undefined {
    const parts = findParts(inventory, action);
    if (!parts) return undefined;
    const { used, target } = parts;
    const outcomes = listOutcomes(content, used, target, action.affix);
    let roll = getNextFloat(rng);
    const outcome = outcomes.find(({ chance }) => (roll -= chance) < 0) ?? outcomes.at(-1);
    if (!outcome) return undefined;
    const affixes = outcome.affixes.map((one): RolledAffix => {
        if (one.value !== undefined) return one;
        const { id, tier } = one;
        return { id, value: rollValue(getAffixDef(content, id), target.level ?? 1, rng, tier) };
    });
    const made = withRareName(content, rng, withAffixes(content, target, affixes));
    const swap = (one: Item) => (one.id === target.id ? made : one);
    return {
        used: used.kind,
        inventory: {
            ...inventory,
            bag: takeFromStack(inventory.bag, used.id).map((one) => ({
                ...one,
                item: swap(one.item),
            })),
            worn: Object.fromEntries(
                Object.entries(inventory.worn).map(([slot, one]) => [slot, swap(one)]),
            ),
        },
    };
}
