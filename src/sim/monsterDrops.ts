import type { Rarity } from './affixes.ts';
import { isUnique, RARITIES, rollItem } from './affixes.ts';
import type { Buff } from './buffs.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import { isInside } from './dungeon.ts';
import type { Item } from './items.ts';
import type { Loot } from './loot.ts';
import type { RiftDef } from './rift.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import type { Actor, World } from './world.ts';

// What monsters in the rift drop, and whom it is for. The numbers live in content.

/** How much a monster drops. */
export interface LootRank {
    /** How many items it drops for sure. */
    sure?: number;
    /** The chance of one more, from 0 to 1. */
    chance?: number;
    /** How many steps up the rarities of what it drops are, see `LootTable.step`. */
    steps?: number;
    /** The first `count` of what it drops are of this rarity or better. */
    atLeast?: { rarity: Rarity; count: number };
    /** What it drops has as many affixes as its rarity allows, of each kind, see `rollItem`. */
    full?: boolean;
    /** The chance of a unique as well, from 0 to 1, of the kinds that drop as uniques. */
    unique?: number;
}

/** What monsters in the rift drop, in one table, so that it is easy to tune. */
export interface LootTable {
    /** What a monster drops whose kind and buffs give it no rank. */
    ordinary: LootRank;
    /**
     * The ranks that kinds and buffs give, see `ActorDef.loot`, from the least to the most. Of
     * several, the last one counts.
     */
    ranks: Readonly<Record<string, LootRank>>;
    /** How often each rarity drops, as weights. */
    rarities: Readonly<Record<Rarity, number>>;
    /**
     * What one step of `LootRank.steps` does: each rarity below `upTo` gives this share of its
     * weight to the next.
     */
    step: { share: number; upTo: Rarity };
    /** What uniques roll their affixes as, whatever drops them. */
    uniques: Rarity;
}

/** Item levels go from 1 to this, see `AffixDef.tiers`. */
export const HIGHEST_ITEM_LEVEL = 10;

const ORDER = Object.keys(RARITIES) as Rarity[];

/** What the items that a rift's monsters drop roll at: its level, within what items have. */
export const getItemLevel = ({ level = 1 }: Pick<RiftDef, 'level'>): number =>
    Math.min(HIGHEST_ITEM_LEVEL, Math.max(1, Math.round(level)));

/** How much a monster of a kind drops, with these buffs. */
export function getLootRank(
    content: Content,
    table: LootTable,
    kind: string,
    buffs: Actor['buffs'],
): LootRank {
    const names = Object.keys(table.ranks);
    const given = [
        getActorDef(content, kind).loot,
        ...Object.keys(buffs).map((buff) => content.buffs?.[buff]?.loot),
    ];
    const best = Math.max(
        -1,
        ...given.map((name) => (name === undefined ? -1 : names.indexOf(name))),
    );
    return table.ranks[names[best] ?? ''] ?? table.ordinary;
}

/** How often each rarity drops, so many steps up. */
export function getRarityWeights(table: LootTable, steps = 0): Record<Rarity, number> {
    const weights = { ...table.rarities };
    const last = ORDER.indexOf(table.step.upTo);
    for (let step = 0; step < steps; step++) {
        // From the top down, so that what moves up a step moves no further in the same one.
        for (let index = last - 1; index >= 0; index--) {
            const [from, to] = [ORDER[index]!, ORDER[index + 1]!];
            const moved = weights[from] * table.step.share;
            weights[from] -= moved;
            weights[to] += moved;
        }
    }
    return weights;
}

function pickByWeight<T>(rng: Rng, choices: readonly (readonly [T, number])[]): T | undefined {
    const total = choices.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
    if (total <= 0) return undefined;
    let roll = getNextFloat(rng) * total;
    for (const [choice, weight] of choices) {
        roll -= Math.max(0, weight);
        if (roll < 0) return choice;
    }
    return choices.findLast(([, weight]) => weight > 0)?.[0];
}

/**
 * Rolls what a monster of a rank drops: how many, of which kinds and rarities, and their affixes,
 * and last any unique.
 */
export function rollLoot(
    content: Content,
    table: LootTable,
    rank: LootRank,
    level: number,
    rng: Rng,
): Omit<Item, 'id'>[] {
    const { sure = 0, chance = 0, steps = 0, atLeast, full = false, unique = 0 } = rank;
    const count = sure + (chance > 0 && getNextFloat(rng) < chance ? 1 : 0);
    const dropping = (uniques: boolean) =>
        Object.entries(content.items ?? {}).flatMap(([kind, def]) =>
            (def.drop ?? 0) > 0 && isUnique(def) === uniques
                ? [[kind, def.drop ?? 0] as const]
                : [],
        );
    const kinds = dropping(false);
    const weights = Object.entries(getRarityWeights(table, steps)) as [Rarity, number][];
    const least = atLeast ? ORDER.indexOf(atLeast.rarity) : 0;
    const better = weights.filter(([rarity]) => ORDER.indexOf(rarity) >= least);
    const items = Array.from({ length: count }, (_, index) => {
        const rarity = pickByWeight(rng, index < (atLeast?.count ?? 0) ? better : weights);
        const kind = pickByWeight(rng, kinds);
        if (kind === undefined) return [];
        return [rollItem(content, kind, level, rarity ?? 'common', rng, { full })];
    }).flat();
    if (unique <= 0 || getNextFloat(rng) >= unique) return items;
    const kind = pickByWeight(rng, dropping(true));
    return kind === undefined
        ? items
        : [...items, rollItem(content, kind, level, table.uniques, rng)];
}

/**
 * Whom each of so many items is for, in turn: the first in `turns` who is `present`, who then goes
 * last. Those who are no longer `around` lose their turn for good, and those present who had none
 * join at the end. Returns the turns after.
 */
export function takeTurns(
    turns: readonly number[],
    around: readonly number[],
    present: readonly number[],
    count: number,
): { owners: (number | undefined)[]; turns: number[] } {
    const order = [
        ...turns.filter((id) => around.includes(id)),
        ...present.filter((id) => !turns.includes(id)),
    ];
    const owners = Array.from({ length: count }, () => {
        const index = order.findIndex((id) => present.includes(id));
        if (index < 0) return undefined;
        const [owner] = order.splice(index, 1);
        order.push(owner!);
        return owner;
    });
    return { owners, turns: order };
}

/**
 * Drops loot where monsters die in the rift, for the players there in turn. Uniques of kinds that
 * nobody has discovered drop unidentified.
 */
export function createMonsterDrops(content: Content, world: World, loot: Pick<Loot, 'drop'>) {
    const isPlayer = ({ kind }: Actor) => getActorDef(content, kind).team === 'players';
    return {
        /** Call when an actor dies, with the buffs it had. */
        died(actor: Actor, had: Readonly<Record<string, Buff>>): void {
            const { loot: table, rift: riftDef } = content;
            const { rift } = world;
            if (!table || !riftDef || !rift || actor.summoned) return;
            if (getActorDef(content, actor.kind).team !== 'monsters') return;
            if (!isInside(rift.dungeon, actor.position)) return;
            const rank = getLootRank(content, table, actor.kind, had);
            const items = rollLoot(content, table, rank, getItemLevel(riftDef), world.rng);
            if (items.length === 0) return;
            const players = world.actors.filter(isPlayer);
            const inside = players.filter(({ position }) => isInside(rift.dungeon, position));
            const { owners, turns } = takeTurns(
                world.lootTurns ?? [],
                players.map(({ id }) => id),
                inside.map(({ id }) => id),
                items.length,
            );
            world.lootTurns = turns;
            loot.drop(items, actor.position, owners, { unidentified: true });
        },
    };
}
