import type { Rarity } from './affixes.ts';
import { isUnique, rollItem } from './affixes.ts';
import type { Content } from './content.ts';
import type { Item, ItemDef } from './items.ts';
import { blend, blendRarities } from './merchantClothes.ts';
import { getDropWeight, getItemDef } from './items.ts';
import { pickByWeight } from './monsterDrops.ts';
import type { Rng } from './rng.ts';

// Bets on items: one says what kind of thing it should be, pays, and only then learns which one it is.

/** What bets cost, and what comes of them. */
export interface BetTable {
    /** How often it is of each rarity, as weights. */
    rarities: Readonly<Record<Rarity, number>>;
    /** How likely it is to be a unique instead, from 0 to 1. */
    unique: number;
    /** The same for a gambler in the best of clothes. Without it, they are only for show. */
    dressedUp?: Pick<BetTable, 'rarities' | 'unique'>;
    /** How many times what a common item is worth a bet costs. */
    markup: number;
    /** What bets on clothes are called, by where those are worn, such as `Boots`. Weapons have names. */
    names: Readonly<Record<string, string>>;
}

/** Every place where an item can be worn. */
export const listSlots = ({ wornOn }: ItemDef): readonly string[] => [wornOn].flat();

/** What one bets on, such as `Boots` or `Ash Spear`. */
export function nameBet(
    content: Content,
    { names }: Pick<BetTable, 'names'>,
    kind: string,
): string {
    const def = getItemDef(content, kind);
    const [slot = ''] = listSlots(def);
    return def.weapon ? def.name : (names[slot] ?? def.name);
}

/** What a bet on a kind can turn out to be, with how often each drops as its weight. */
function listOutcomes(
    content: Content,
    { kind, level }: { kind: string; level: number },
    uniques: boolean,
): [string, number][] {
    const bet = getItemDef(content, kind);
    const slots = listSlots(bet);
    const isMeant = (other: string, def: ItemDef) => {
        // Every weapon is a bet of its own, but there may be no unique of the same kind.
        if (bet.weapon && !uniques) return other === kind;
        // A shield is worn in the same place as a weapon.
        if (!bet.weapon !== !def.weapon) return false;
        return listSlots(def).some((slot) => slots.includes(slot));
    };
    const list = (isIncluded: typeof isMeant) =>
        Object.entries(content.items ?? {}).flatMap(([other, def]): [string, number][] => {
            const weight = getDropWeight(def, level);
            const isRight = isUnique(def) === uniques && weight > 0 && isIncluded(other, def);
            return isRight ? [[other, weight]] : [];
        });
    const meant = list(isMeant);
    // Not every place has a unique yet, and a jackpot is never let down by that.
    return meant.length > 0 || !uniques ? meant : list(() => true);
}

/**
 * What one can bet on at an item level: every kind of weapon, and every place where clothes are worn, each as
 * an item that stands for it.
 */
export function listBets({ items = {} }: Content, level: number): string[] {
    const seen = new Set<string>();
    return Object.entries(items).flatMap(([kind, def]) => {
        if (isUnique(def) || getDropWeight(def, level) === 0) return [];
        if (def.weapon) return [kind];
        const [slot, ...others] = listSlots(def);
        // What fits in several places would leave open which of them is meant.
        if (slot === undefined || others.length > 0 || seen.has(slot)) return [];
        seen.add(slot);
        return [kind];
    });
}

/** The odds with a gambler who is dressed this well, see `getStyle`. */
export const getOdds = (bets: BetTable, style: number): Pick<BetTable, 'rarities' | 'unique'> => {
    const { rarities, unique, dressedUp = bets } = bets;
    return {
        rarities: blendRarities(rarities, dressedUp.rarities, style),
        unique: blend(unique, dressedUp.unique, style),
    };
};

/** Rolls what a bet turns out to be. `on` is what stands for it, with its level. */
export function rollBet(
    content: Content,
    rng: Rng,
    { rarities, unique }: Pick<BetTable, 'rarities' | 'unique'>,
    { kind, level = 1 }: Pick<Item, 'kind' | 'level'>,
): Omit<Item, 'id'> {
    const special = pickByWeight(rng, [
        [true, unique],
        [false, 1 - unique],
    ]);
    const jackpot = special
        ? pickByWeight(rng, listOutcomes(content, { kind, level }, true))
        : undefined;
    const rolled =
        jackpot ?? pickByWeight(rng, listOutcomes(content, { kind, level }, false)) ?? kind;
    const weights = Object.entries(rarities) as [Rarity, number][];
    return rollItem(content, rolled, level, pickByWeight(rng, weights) ?? 'common', rng);
}
