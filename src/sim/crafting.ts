import type { AffixDef, AffixTier } from './affixes.ts';
import { findAffixDef, getAlteredDef, getTier, growValue, listAffixesFor } from './affixes.ts';
import type { Content } from './content.ts';
import type { Inventory, ItemAction } from './inventory.ts';
import { getWornItems } from './inventory.ts';
import type { Item, RolledAffix } from './items.ts';
import { getItemDef } from './items.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import { takeFromStack } from './stacks.ts';

// Items that are used on others. Clients work out what could come of it, to show it, and the server
// rolls what does.

export type CraftAction = Extract<ItemAction, { type: 'craft' }>;

/** What an affix can turn into, and how likely that is, from 0 to 1. */
export interface CraftOutcome {
    id: string;
    affix: AffixDef;
    /** What it rolls between, which is the tier that the old one had. */
    tier: AffixTier;
    chance: number;
}

/**
 * The family of one of an item's affixes as a wheel: every member that could be there instead, with that
 * affix itself among them, in the order that content lists them. Members that the item can't roll, or not in the
 * same tier, aren't on it. What the affix itself makes of the item doesn't count, as it goes.
 */
function listWheel(content: Content, item: Item, id: string): Omit<CraftOutcome, 'chance'>[] {
    const { level = 1, affixes = [], kind } = item;
    const current = findAffixDef(content, id);
    const tierNow = current && getTier(current, level);
    if (!current || !tierNow) return [];
    const step = current.tiers.indexOf(tierNow);
    const others = affixes.filter((one) => one.id !== id);
    const able = new Set(
        listAffixesFor(content, getAlteredDef(content, { kind, affixes: others })).map(
            ([one]) => one,
        ),
    );
    return Object.entries(content.affixes ?? {}).flatMap(([one, affix]) => {
        const tier = affix.tiers[step];
        const isMember = affix.family === current.family && affix.kind === current.kind;
        if (!isMember || !tier || tier.level > level) return [];
        return one === id || able.has(one) ? [{ id: one, affix, tier }] : [];
    });
}

/** What using one of these items on an affix can come to. Nothing if it can't be used on it. */
export function listOutcomes(
    content: Content,
    tool: Pick<Item, 'kind'>,
    item: Item,
    id: string,
): CraftOutcome[] {
    const { craft } = getItemDef(content, tool.kind);
    if (!craft || !item.affixes?.some((one) => one.id === id)) return [];
    const wheel = listWheel(content, item, id);
    const at = wheel.findIndex((one) => one.id === id);
    const weighed = wheel.flatMap((one, index) => {
        const steps = (index - at + wheel.length) % wheel.length;
        const weight = steps === 0 ? 0 : craft.weigh(steps, wheel.length);
        return weight > 0 ? [{ ...one, weight }] : [];
    });
    const total = weighed.reduce((sum, { weight }) => sum + weight, 0);
    return weighed.map(({ weight, ...one }) => ({ ...one, chance: weight / total }));
}

/** Whether there is any affix on an item that this could be used on. */
export const canCraft = (content: Content, tool: Pick<Item, 'kind'>, item: Item): boolean =>
    (item.affixes ?? []).some(({ id }) => listOutcomes(content, tool, item, id).length > 0);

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

/** An item with another affix in the place of one of its own. What the old one remembered is gone. */
function replaceAffix(item: Item, id: string, rolled: RolledAffix): Item {
    const { state, ...rest } = item;
    const remembered = Object.fromEntries(
        Object.entries(state?.affixes ?? {}).filter(([one]) => one !== id),
    );
    return {
        ...rest,
        affixes: (item.affixes ?? []).map((one) => (one.id === id ? rolled : one)),
        ...(state && { state: { version: state.version + 1, affixes: remembered } }),
    };
}

/** What someone carries after using something up on an affix, or undefined if it can't be used on it. */
export function craft(
    content: Content,
    rng: Rng,
    inventory: Inventory,
    action: CraftAction,
): Inventory | undefined {
    const parts = findParts(inventory, action);
    if (!parts) return undefined;
    const { used, target } = parts;
    const outcomes = listOutcomes(content, used, target, action.affix);
    let roll = getNextFloat(rng);
    const outcome = outcomes.find(({ chance }) => (roll -= chance) < 0) ?? outcomes.at(-1);
    if (!outcome) return undefined;
    const { id, affix, tier } = outcome;
    const rolled = tier.min + Math.floor(getNextFloat(rng) * (tier.max - tier.min + 1));
    const value = growValue(affix, rolled, target.level ?? 1);
    const made = replaceAffix(target, action.affix, { id, value });
    const swap = (one: Item) => (one.id === target.id ? made : one);
    return {
        ...inventory,
        bag: takeFromStack(inventory.bag, used.id).map((one) => ({ ...one, item: swap(one.item) })),
        worn: Object.fromEntries(
            Object.entries(inventory.worn).map(([slot, one]) => [slot, swap(one)]),
        ),
    };
}
