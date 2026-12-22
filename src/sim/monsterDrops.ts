import type { Rarity } from './affixes.ts';
import { isUnique, RARITIES, rollItem } from './affixes.ts';
import type { Buff } from './buffs.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import { isInside } from './dungeon.ts';
import type { Item } from './items.ts';
import type { DropOptions, Loot } from './loot.ts';
import type { RiftDef } from './rift.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import { getUnitShare, isLastOfUnit } from './units.ts';
import type { Actor, Vec2, World } from './world.ts';

// What monsters and chests in the rift drop, and whom it is for. The numbers live in content.

/** An item that drops for sure, of this rarity whatever the weights say. */
export interface GivenItem {
    rarity: Rarity;
    /** It has as many affixes as its rarity allows, of each kind, see `rollItem`. Not if unique. */
    full?: boolean;
    /** The chance that it is of a kind that drops as a unique instead, from 0 to 1. */
    unique?: number;
}

/** How much a unit of monsters drops, or a chest. */
export interface LootRank {
    /** How many items it drops for sure. A unit's come from its last member to die. */
    sure?: number;
    /** More items that drop for sure. */
    given?: readonly GivenItem[];
    /** The chance of one more, from 0 to 1. The members of a unit share it. */
    chance?: number;
    /** How many steps up the rarities of what it drops are, see `LootTable.step`. */
    steps?: number;
    /** Every player in the rift gets all of this. Otherwise they take turns. */
    each?: boolean;
}

/** What monsters in the rift drop, in one table, so that it is easy to tune. */
export interface LootTable {
    /** What a unit drops whose kind and buffs give it no rank. */
    ordinary: LootRank;
    /**
     * The ranks that kinds and buffs give, see `ActorDef.loot`, from the least to the most, and those
     * of chests, see `EntityContext.dropLoot`. Of several, the last one counts.
     */
    ranks: Readonly<Record<string, LootRank>>;
    /** How often each rarity drops, as weights. */
    rarities: Readonly<Record<Rarity, number>>;
    /**
     * What one step of `LootRank.steps` does: each rarity below `upTo` gives this share of its
     * weight to the next.
     */
    step: { share: number; upTo: Rarity };
}

/** Item levels go from 1 to this, see `AffixDef.tiers`. */
export const HIGHEST_ITEM_LEVEL = 10;

const ORDER = Object.keys(RARITIES) as Rarity[];

/** What the items that a rift's monsters drop roll at: its level, within what items have. */
export const getItemLevel = ({ level = 1 }: Pick<RiftDef, 'level'>): number =>
    Math.min(HIGHEST_ITEM_LEVEL, Math.max(1, Math.round(level)));

/** How much a unit of a kind drops, with these buffs. */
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

/** Whose death it is: the share of its unit, and whether that was the last of it. */
export interface UnitPart {
    share: number;
    isLast: boolean;
}

const WHOLE: UnitPart = { share: 1, isLast: true };

/**
 * Rolls what a member of a unit of a rank drops, or a unit of one: how many, of which kinds and
 * rarities, and their affixes. Units of any size drop the same on average.
 */
export function rollLoot(
    content: Content,
    table: LootTable,
    { sure = 0, given = [], chance = 0, steps = 0 }: LootRank,
    level: number,
    rng: Rng,
    { share, isLast }: UnitPart = WHOLE,
): Omit<Item, 'id'>[] {
    const dropping = (uniques: boolean) =>
        Object.entries(content.items ?? {}).flatMap(([kind, def]) =>
            (def.drop ?? 0) > 0 && isUnique(def) === uniques
                ? [[kind, def.drop ?? 0] as const]
                : [],
        );
    const roll = ({ rarity, full = false, unique = 0 }: GivenItem) => {
        const special =
            unique > 0 && getNextFloat(rng) < unique
                ? pickByWeight(rng, dropping(true))
                : undefined;
        const kind = special ?? pickByWeight(rng, dropping(false));
        if (kind === undefined) return [];
        return [rollItem(content, kind, level, rarity, rng, { full: full && !special })];
    };
    const weights = Object.entries(getRarityWeights(table, steps)) as [Rarity, number][];
    const count = (isLast ? sure : 0) + (chance > 0 && getNextFloat(rng) < chance * share ? 1 : 0);
    const any = Array.from({ length: count }, () =>
        roll({ rarity: pickByWeight(rng, weights) ?? 'common' }),
    );
    return [...(isLast ? given.map(roll) : []), ...any].flat();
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

export type MonsterDrops = ReturnType<typeof createMonsterDrops>;

/**
 * Drops loot in the rift, where monsters die and chests open, for the players there: in turn, or for
 * each of them. Uniques of kinds that nobody has discovered drop unidentified.
 */
export function createMonsterDrops(content: Content, world: World, loot: Pick<Loot, 'drop'>) {
    const isPlayer = ({ kind }: Actor) => getActorDef(content, kind).team === 'players';

    const drop = (rank: LootRank, position: Vec2, part?: UnitPart, options?: DropOptions) => {
        const { loot: table, rift: riftDef } = content;
        const { rift } = world;
        if (!table || !riftDef || !rift) return;
        const roll = () => rollLoot(content, table, rank, getItemLevel(riftDef), world.rng, part);
        const players = world.actors.filter(isPlayer);
        const inside = players
            .filter((player) => isInside(rift.dungeon, player.position))
            .map(({ id }) => id);
        const land = (items: Omit<Item, 'id'>[], owners: (number | undefined)[]) => {
            if (items.length > 0)
                loot.drop(items, position, owners, { ...options, unidentified: true });
        };
        if (rank.each) {
            const theirs = inside.flatMap((owner) => roll().map((item) => ({ item, owner })));
            land(
                theirs.map(({ item }) => item),
                theirs.map(({ owner }) => owner),
            );
            return;
        }
        const items = roll();
        if (items.length === 0) return;
        const around = players.map(({ id }) => id);
        const { owners, turns } = takeTurns(world.lootTurns ?? [], around, inside, items.length);
        world.lootTurns = turns;
        land(items, owners);
    };

    return {
        /** Call when an actor dies, with the buffs it had. */
        died(actor: Actor, had: Readonly<Record<string, Buff>>): void {
            const { loot: table } = content;
            if (!table || !world.rift || actor.summoned) return;
            if (getActorDef(content, actor.kind).team !== 'monsters') return;
            if (!isInside(world.rift.dungeon, actor.position)) return;
            drop(getLootRank(content, table, actor.kind, had), actor.position, {
                share: getUnitShare(actor),
                isLast: isLastOfUnit(world, actor),
            });
        },

        /** Drops what something else than a monster gives, by a rank in `LootTable.ranks`. */
        give(name: string, position: Vec2, options?: DropOptions): void {
            if (!content.loot) return;
            const rank = content.loot.ranks[name];
            if (!rank) throw new Error(`Unknown loot rank: ${name}`);
            drop(rank, position, undefined, options);
        },
    };
}
