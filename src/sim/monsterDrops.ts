import type { Rarity } from './affixes.ts';
import { getRarityFor, isUnique, openFor, RARITIES, rollItem } from './affixes.ts';
import type { Buff } from './buffs.ts';
import type { Content } from './content.ts';
import { getActorDef, getActorDefOfKind, getOwnDef, isPlayer } from './content.ts';
import { getRadius } from './actorStats.ts';
import { isInside } from './dungeon.ts';
import type { Item, ItemDef } from './items.ts';
import { fitsSlot, getDropWeight } from './items.ts';
import type { DropOptions, Loot } from './loot.ts';
import type { Rift } from './rift.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import { getUnitShare, isLastOfUnit } from './units.ts';
import type { Actor, ActorIdentity, Vec2, World } from './world.ts';

// What monsters and chests in the rift drop, and whom it is for. The numbers live in content.

/** A number for each level of the rift: that of the last level listed up to it, and 0 before the first. */
export type ByLevel = Readonly<Record<number, number>>;

export const getAtLevel = (values: ByLevel, level: number): number =>
    Object.entries(values).findLast(([from]) => Number(from) <= level)?.[1] ?? 0;

/** An item that drops for sure, whatever the weights say. */
export interface GivenItem {
    /** How many affixes it has, which its rarity follows from. */
    affixes: ByLevel;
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
    /**
     * How many mementos it drops on average at a level, besides the rest, such as 1.25 for one and a chance of
     * another. The members of a unit share it. None, if missing. Which kinds goes by `MementoDef.drop`.
     */
    mementos?: ByLevel;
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
    /** How often each rarity drops, from the first level on. It changes evenly between those listed. */
    rarities: readonly [RarityStage, ...RarityStage[]];
    /** What one step of `LootRank.steps` does: each rarity gives this share of its weight to the next. */
    stepShare: number;
}

export interface RarityStage {
    /** The level of the rift. */
    level: number;
    /** Relative to each other. */
    weights: Readonly<Record<Rarity, number>>;
    /** Steps lead no further than here, until the next stage. */
    stepsUpTo: Rarity;
}

/** Item levels go from 1 to this, see `AffixDef.tiers`. */
export const HIGHEST_ITEM_LEVEL = 10;

/** How far beyond the body of a monster its loot flies, at least, so that it is seen to. */
const TOSS = 0.5;

const ORDER = Object.keys(RARITIES) as Rarity[];

/** What the items that a rift's monsters drop roll at: its level, within what items have. */
export const getItemLevel = ({ level = 1 }: Pick<Rift, 'level'>): number =>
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
        getActorDefOfKind(content, kind).loot,
        ...Object.keys(buffs).map((buff) => content.buffs?.[buff]?.loot),
    ];
    const best = Math.max(
        -1,
        ...given.map((name) => (name === undefined ? -1 : names.indexOf(name))),
    );
    return table.ranks[names[best] ?? ''] ?? table.ordinary;
}

/** How often each rarity drops in a rift of this level, so many steps up. */
export function getRarityWeights(
    { rarities, stepShare }: LootTable,
    level: number,
    steps = 0,
): Record<Rarity, number> {
    const now = rarities.findLast((stage) => stage.level <= level) ?? rarities[0];
    const next = rarities.find((stage) => stage.level > level) ?? now;
    const part = Math.max(0, (level - now.level) / Math.max(1, next.level - now.level));
    const between = (rarity: Rarity) =>
        now.weights[rarity] + (next.weights[rarity] - now.weights[rarity]) * part;
    const weights: Record<Rarity, number> = {
        common: between('common'),
        magic: between('magic'),
        rare: between('rare'),
        legendary: between('legendary'),
    };
    const last = ORDER.indexOf(now.stepsUpTo);
    for (let step = 0; step < steps; step++) {
        // From the top down, so that what moves up a step moves no further in the same one.
        for (let index = last - 1; index >= 0; index--) {
            const [from, to] = [ORDER[index]!, ORDER[index + 1]!];
            const moved = weights[from] * stepShare;
            weights[from] -= moved;
            weights[to] += moved;
        }
    }
    return weights;
}

/** One of these, by chance. Undefined if none has any weight. */
export function pickByWeight<T>(
    rng: Rng,
    choices: readonly (readonly [T, number])[],
): T | undefined {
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

/** An item to wear that is going to drop, before anyone knows what kind it is. */
interface PlannedGear extends Pick<GivenItem, 'unique'> {
    rarity: Rarity;
    /** As its rarity allows, if missing. */
    affixCount?: number;
    /** It drops for sure, so it is always something that whoever it is for can wear. */
    isSure: boolean;
}

/** Any item that is going to drop. */
type PlannedItem = PlannedGear | 'memento';

/** How many items a member of a unit of a rank drops, or a unit of one, and of which rarities. */
function planGear(
    table: LootTable,
    { sure = 0, given = [], chance = 0, steps = 0 }: LootRank,
    level: number,
    rng: Rng,
    { share, isLast }: UnitPart,
): PlannedGear[] {
    const weights = Object.entries(getRarityWeights(table, level, steps)) as [Rarity, number][];
    const any = (isSure: boolean) => ({ rarity: pickByWeight(rng, weights) ?? 'common', isSure });
    const giveGear = ({ affixes, unique = 0 }: GivenItem): PlannedGear => {
        const affixCount = getAtLevel(affixes, level);
        return { rarity: getRarityFor(affixCount), affixCount, unique, isSure: true };
    };
    return [
        ...(isLast ? given.map(giveGear) : []),
        ...Array.from({ length: isLast ? sure : 0 }, () => any(true)),
        ...(chance > 0 && getNextFloat(rng) < chance * share ? [any(false)] : []),
    ];
}

/** The same with its mementos. */
function planLoot(
    table: LootTable,
    rank: LootRank,
    level: number,
    rng: Rng,
    part: UnitPart,
): PlannedItem[] {
    const gear = planGear(table, rank, level, rng, part);
    const mementos = getAtLevel(rank.mementos ?? {}, level);
    if (mementos <= 0) return gear;
    const expected = mementos * part.share;
    const count = Math.floor(expected) + (getNextFloat(rng) < expected % 1 ? 1 : 0);
    return [...gear, ...Array.from({ length: count }, () => 'memento' as const)];
}

type CanWear = (def: ItemDef) => boolean;
/** Whether something may drop at all, where someone asked for something. */
type IsWanted = (kind: string, def: ItemDef) => boolean;

/** Whether someone has any slot that takes an item, when they are themselves. */
export function canEverWear(content: Content, who: ActorIdentity, def: ItemDef): boolean {
    return getOwnDef(content, who).body?.slots.some((slot) => fitsSlot(def, slot)) ?? false;
}

/**
 * Rolls what a planned item is, and its affixes. What drops by chance is rolled once more if it can't
 * be worn, at the same rarity, so that it still can drop but rarely does. Nothing if no kind that
 * `isWanted` drops at this level.
 */
function rollPlanned(
    content: Content,
    planned: PlannedItem,
    level: number,
    rng: Rng,
    canWear: CanWear,
    isWanted: IsWanted = () => true,
): Omit<Item, 'id'>[] {
    if (planned === 'memento') {
        const kinds = Object.entries(content.items ?? {}).flatMap(([kind, { memento }]) =>
            memento ? [[kind, memento.drop] as const] : [],
        );
        const kind = pickByWeight(rng, kinds);
        return kind === undefined ? [] : [{ kind }];
    }
    const { rarity, affixCount, unique = 0, isSure } = planned;
    const pickKind = (uniques: boolean) => {
        const dropping = Object.entries(content.items ?? {}).flatMap(([kind, def]) =>
            getDropWeight(def, level) > 0 && isUnique(def) === uniques && isWanted(kind, def)
                ? [{ choice: [kind, getDropWeight(def, level)] as const, fits: canWear(def) }]
                : [],
        );
        const fitting = dropping.filter(({ fits }) => fits);
        const pick = (from: typeof dropping) =>
            pickByWeight(
                rng,
                from.map(({ choice }) => choice),
            );
        if (isSure) return pick(fitting);
        const first = pick(dropping);
        return fitting.some(({ choice: [kind] }) => kind === first) ? first : pick(dropping);
    };
    const special = unique > 0 && getNextFloat(rng) < unique ? pickKind(true) : undefined;
    const kind = special ?? pickKind(false);
    if (kind === undefined) return [];
    return [
        rollItem(content, kind, level, rarity, rng, {
            ...(affixCount !== undefined && { affixCount }),
        }),
    ];
}

/**
 * Rolls what a member of a unit of a rank drops, or a unit of one: how many, of which kinds and
 * rarities, and their affixes. Units of any size drop the same on average. `canWear` is about whom it
 * is for.
 */
export function rollLoot(
    content: Content,
    table: LootTable,
    rank: LootRank,
    level: number,
    rng: Rng,
    part: UnitPart = WHOLE,
    canWear: CanWear = () => true,
): Omit<Item, 'id'>[] {
    return planLoot(table, rank, level, rng, part).flatMap((planned) =>
        rollPlanned(content, planned, level, rng, canWear),
    );
}

/**
 * Rolls one item as ordinary monsters drop them, for someone who asked for it: of the kinds that they want,
 * and of this rarity if one is given. Uniques only if nothing else `isWanted`, as they never drop by the
 * way. Undefined if none of it drops at this level.
 */
export function rollWanted(
    content: Content,
    table: LootTable,
    level: number,
    rng: Rng,
    {
        isWanted,
        canWear,
        rarity,
    }: { isWanted: IsWanted; canWear: CanWear; rarity?: Rarity | undefined },
): Omit<Item, 'id'> | undefined {
    const [any] = planGear(table, { steps: table.ordinary.steps ?? 0, sure: 1 }, level, rng, WHOLE);
    if (!any) return undefined;
    const planned = { rarity: rarity ?? any.rarity, isSure: false };
    const roll = (unique: number) =>
        rollPlanned(content, { ...planned, unique }, level, rng, canWear, isWanted)[0];
    return roll(0) ?? roll(1);
}

/** The item levels at which any of these kinds drops, from the lowest. */
export function listDropLevels(content: Content, isWanted: IsWanted): number[] {
    const wanted = Object.entries(content.items ?? {}).filter(([kind, def]) => isWanted(kind, def));
    return Array.from({ length: HIGHEST_ITEM_LEVEL }, (_, index) => index + 1).filter((level) =>
        wanted.some(([, def]) => getDropWeight(def, level) > 0),
    );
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
    const drop = (
        rank: LootRank,
        position: Vec2,
        part: UnitPart = WHOLE,
        options?: DropOptions,
    ) => {
        const { loot: table } = content;
        const { rift } = world;
        if (!table || !rift) return;
        const { rng } = world;
        const level = getItemLevel(rift);
        const players = world.actors.filter((actor) => isPlayer(content, actor));
        const inside = players.filter((player) => isInside(rift.dungeon, player.position));
        const findOwner = (id: number | undefined) => players.find((player) => player.id === id);
        const canWearOf = (owner: Actor | undefined): CanWear => {
            // For whoever comes by.
            return owner ? (def) => canEverWear(content, owner, def) : () => true;
        };
        const plan = () => planLoot(table, rank, level, rng, part);
        const land = (planned: readonly { one: PlannedItem; owner: number | undefined }[]) => {
            const items = planned.flatMap(({ owner, one }) => {
                const player = findOwner(owner);
                const opened = player ? openFor(content, player.kind) : content;
                return rollPlanned(opened, one, level, rng, canWearOf(player)).map((item) => ({
                    item,
                    owner,
                }));
            });
            if (items.length === 0) return;
            loot.drop(
                items.map(({ item }) => item),
                position,
                items.map(({ owner }) => owner),
                { ...options, unidentified: true },
            );
        };
        if (rank.each) {
            land(inside.flatMap(({ id }) => plan().map((one) => ({ one, owner: id }))));
            return;
        }
        // Whom it is for comes first, because what it is depends on what they can wear.
        const planned = plan();
        if (planned.length === 0) return;
        const { owners, turns } = takeTurns(
            world.lootTurns ?? [],
            players.map(({ id }) => id),
            inside.map(({ id }) => id),
            planned.length,
        );
        world.lootTurns = turns;
        land(planned.map((one, index) => ({ one, owner: owners[index] })));
    };

    return {
        /** Call when an actor dies, with the buffs it had. */
        died(actor: Actor, had: Readonly<Record<string, Buff>>): void {
            const { loot: table } = content;
            if (!table || !world.rift || actor.summoned) return;
            if (getActorDef(content, actor).team !== 'monsters') return;
            if (!isInside(world.rift.dungeon, actor.position)) return;
            drop(
                getLootRank(content, table, actor.kind, had),
                actor.position,
                { share: getUnitShare(actor), isLast: isLastOfUnit(world, actor) },
                { solid: getRadius(content, actor) + TOSS },
            );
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
