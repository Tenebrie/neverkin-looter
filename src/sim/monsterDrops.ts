import type { Rarity, TierOdds } from './affixes.ts';
import { getRarity, getRarityFor, isUnique, openFor, RARITIES, rollItem } from './affixes.ts';
import type { Buff } from './buffs.ts';
import type { Content } from './content.ts';
import { canEverWear, getActorDef, getActorDefOfKind, isPlayer } from './content.ts';
import { getRadius } from './actorStats.ts';
import { isInside } from './dungeon.ts';
import type { Item, ItemDef } from './items.ts';
import { getItemWorth, getLeastWorth } from './itemWorth.ts';
import { getDropWeight } from './items.ts';
import type { DropOptions, Loot } from './loot.ts';
import type { Queued } from './lootQueue.ts';
import { takeFromQueue } from './lootQueue.ts';
import type { Rift } from './rift.ts';
import { getDifficulty } from './rift.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import { getUnitShare, isLastOfUnit } from './units.ts';
import type { Actor, Vec2, World } from './world.ts';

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

/** Drops so many things, whatever they are worth. */
interface LootCounts {
    /** How many items it drops for sure. A unit's come from its last member to die. */
    sure?: number;
    /** More items that drop for sure. */
    given?: readonly GivenItem[];
    /** The chance of one more, from 0 to 1. The members of a unit share it. */
    chance?: number;
    /**
     * How many mementos it drops on average at a level, besides the rest, such as 1.25 for one and a chance of
     * another. The members of a unit share it. None, if missing. Which kinds goes by `MementoDef.drop`.
     */
    mementos?: ByLevel;
    budget?: never;
}

/** Drops things until they are worth so much together, see `getItemWorth`. A unit's come from its last member to die. */
export interface LootBudget {
    /**
     * How much. Each thing has to fit into what is left of it, or to be worth only a little more, see `SLACK`.
     * Once nothing is found that does, what is left is lost.
     */
    worth: ByLevel;
    /**
     * What it always drops, before anything else: an item of at least some rarity, which fits if any does, or
     * one that is given even if it is worth more than all of the budget.
     */
    first: { atLeast: Rarity } | GivenItem;
    /** How many things it drops at most. */
    most: ByLevel;
    /** How often what comes after the first is a memento, from 0 to 1. Which kinds goes by `MementoDef.drop`. */
    mementoShare: ByLevel;
}

/** How much a unit of monsters drops, or a chest: by counts and chances, or by what it is worth. */
export type LootRank = {
    /** How many steps up the rarities of what it drops are, see `LootTable.stepShare`. */
    steps?: number;
    /** Every player in the rift gets all of this. Otherwise they take turns. */
    each?: boolean;
} & (
    LootCounts | ({ budget: LootBudget } & { [Key in Exclude<keyof LootCounts, 'budget'>]?: never })
);

type CountedRank = Extract<LootRank, LootCounts>;
type BudgetRank = Extract<LootRank, { budget: LootBudget }>;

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
    /**
     * How often what drops, or what a shop has, is one level higher than usual, two levels, and so on, each from 0 to
     * 1. So the next bases and tiers of affixes turn up now and then before their level. Never, if missing.
     */
    higherLevels?: readonly number[];
    /**
     * How often what drops for someone comes from their queue, if anything there can, in place of what would have
     * dropped, from 0 to 1, see `lootQueue.ts`. A `GivenItem` never does. Never, if missing.
     */
    fromQueue?: number;
}

/** What drops in one rift: the table, and the odds for the tiers of affixes there, which are the usual ones if missing. */
export type RiftLoot = LootTable & { tierOdds?: TierOdds | undefined };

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

/** How much more than what is left of a budget something may be worth, as a share of that. */
const SLACK = 0.25;
/** Of so many that fit, it takes the one that is worth the most, so that it isn't all small change. */
const CHOICES = 3;
/** How often it rolls for something that fits into a budget. */
const MOST_TRIES = 20;

/** How far beyond the body of a monster its loot flies, at least, so that it is seen to. */
const TOSS = 0.5;

const ORDER = Object.keys(RARITIES) as Rarity[];

/** What the items that a rift's monsters drop roll at: its level, within what items have. */
export const getItemLevel = ({ level = 1 }: Pick<Rift, 'level'>): number =>
    Math.min(HIGHEST_ITEM_LEVEL, Math.max(1, Math.round(level)));

/** The level of one item where they usually have this one, see `LootTable.higherLevels`. */
export function rollItemLevel(
    { higherLevels = [] }: Pick<LootTable, 'higherLevels'>,
    level: number,
    rng: Rng,
): number {
    if (higherLevels.length === 0) return level;
    let left = getNextFloat(rng);
    const above = higherLevels.findIndex((chance) => (left -= chance) < 0) + 1;
    // Never below what it was, as tools also measure levels that the game doesn't have yet.
    return Math.max(level, getItemLevel({ level: level + above }));
}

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

/** The first level at which any monster or chest drops a rarity by its weights, rather than as a `GivenItem`. */
export const findFirstLevel = (table: LootTable, rarity: Rarity): number | undefined =>
    Array.from({ length: HIGHEST_ITEM_LEVEL }, (_, index) => index + 1).find((level) =>
        [table.ordinary, ...Object.values(table.ranks)].some(
            ({ steps }) => getRarityWeights(table, level, steps)[rarity] > 0,
        ),
    );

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
    /** Something from the queue of whoever it is for may take its place. */
    isOrdinary: boolean;
}

/** Any item that is going to drop. */
type PlannedItem = PlannedGear | 'memento';

function planGiven({ affixes, unique = 0 }: GivenItem, level: number): PlannedGear {
    const affixCount = getAtLevel(affixes, level);
    return {
        rarity: getRarityFor(affixCount),
        affixCount,
        unique,
        isSure: true,
        isOrdinary: false,
    };
}

/** How many items a member of a unit of a rank drops, or a unit of one, and of which rarities. */
function planGear(
    table: LootTable,
    { sure = 0, given = [], chance = 0, steps = 0 }: CountedRank,
    level: number,
    rng: Rng,
    { share, isLast }: UnitPart,
): PlannedGear[] {
    const weights = Object.entries(getRarityWeights(table, level, steps)) as [Rarity, number][];
    const any = (isSure: boolean) => ({
        ...{ rarity: pickByWeight(rng, weights) ?? 'common', isSure },
        isOrdinary: true,
    });
    return [
        ...(isLast ? given.map((one) => planGiven(one, level)) : []),
        ...Array.from({ length: isLast ? sure : 0 }, () => any(true)),
        ...(chance > 0 && getNextFloat(rng) < chance * share ? [any(false)] : []),
    ];
}

/** The same with its mementos. */
function planLoot(
    table: LootTable,
    rank: CountedRank,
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
    {
        isWanted = () => true,
        tierOdds,
    }: { isWanted?: IsWanted; tierOdds?: TierOdds | undefined } = {},
): Omit<Item, 'id'>[] {
    if (planned === 'memento') {
        const kinds = Object.entries(content.items ?? {}).flatMap(([kind, { memento }]) =>
            memento && level >= memento.dropsFrom ? [[kind, memento.drop] as const] : [],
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
            ...(tierOdds && { tierOdds }),
        }),
    ];
}

/** The same for what drops in a rift of a level, where some items are of a higher one. */
const rollDropped = (
    content: Content,
    table: RiftLoot,
    planned: PlannedItem,
    level: number,
    rng: Rng,
    canWear: CanWear,
) => {
    const own = planned === 'memento' ? level : rollItemLevel(table, level, rng);
    return rollPlanned(content, planned, own, rng, canWear, { tierOdds: table.tierOdds });
};

/** Whom something is for, which decides what it can be. */
interface Receiver {
    /** With what is only for their class, see `openFor`. */
    content: Content;
    canWear: CanWear;
    /** Whose queue it may come from. Nobody's, if missing. */
    owner?: Queued | undefined;
}

/**
 * Something from the queue of whoever it is for, to take the place of what was rolled for them, if chance has it and
 * it `fits`. Whoever has nothing in it uses up no random numbers.
 */
function rollQueued(
    table: RiftLoot,
    { content, owner }: Receiver,
    level: number,
    rng: Rng,
    fits: (item: Omit<Item, 'id'>) => boolean = () => true,
): Omit<Item, 'id'> | undefined {
    const { fromQueue = 0, tierOdds } = table;
    if (!owner?.lootQueue?.length || getNextFloat(rng) >= fromQueue) return undefined;
    const own = rollItemLevel(table, level, rng);
    return takeFromQueue(owner, { content, level: own, rng, tierOdds, fits });
}

/** Whom the next thing is for, by how many there are before it. */
type GetReceiver = (index: number) => Receiver;

/** Rolls things until a budget is spent, see `LootBudget`. */
function fillBudget(
    table: RiftLoot,
    { budget, steps = 0, each = false }: BudgetRank,
    level: number,
    rng: Rng,
    getReceiver: GetReceiver,
): Omit<Item, 'id'>[] {
    const { worth, first, most, mementoShare } = budget;
    const weights = getRarityWeights(table, level, steps);
    const items: Omit<Item, 'id'>[] = [];
    let left = getAtLevel(worth, level);
    const roll = (planned: PlannedItem) => {
        const { content, canWear } = getReceiver(items.length);
        if (!content.trade) throw new Error('A loot budget needs to know what items are worth');
        const [item] = rollDropped(content, table, planned, level, rng, canWear);
        return item && { item, worth: getItemWorth(content, item) };
    };
    type Rolled = ReturnType<typeof roll>;
    const fits = ({ worth }: { worth: number }) => worth <= left * (1 + SLACK);
    /** The most valuable of so many that fit, or else the one that is worth the least. */
    const rollFitting = (plan: () => PlannedItem | undefined, choices: number): Rolled => {
        const fitting: NonNullable<Rolled>[] = [];
        let least: Rolled;
        for (let tries = 0; tries < MOST_TRIES && fitting.length < choices; tries++) {
            const planned = plan();
            const one = planned && roll(planned);
            if (!one) break;
            if (fits(one)) fitting.push(one);
            else if (one.worth < (least?.worth ?? Infinity)) least = one;
        }
        return fitting.sort((a, b) => b.worth - a.worth)[0] ?? least;
    };
    /** Only of rarities that can fit, or most tries would be wasted on others. */
    const pickRarity = (atLeast: Rarity): Rarity | undefined => {
        const { trade } = getReceiver(items.length).content;
        const fitting = ORDER.slice(ORDER.indexOf(atLeast)).filter(
            (rarity) => !trade || fits({ worth: getLeastWorth(trade.worth, rarity, level) }),
        );
        return pickByWeight(
            rng,
            fitting.map((rarity) => [rarity, weights[rarity]]),
        );
    };
    const rollFirst = (atLeast: Rarity) =>
        rollFitting(
            () => ({ rarity: pickRarity(atLeast) ?? atLeast, isSure: true, isOrdinary: true }),
            CHOICES,
        );
    const rollNext = () =>
        rollFitting(() => {
            const rarity = pickRarity('common');
            // What everyone gets is theirs alone, so all of it is something that they can wear.
            return rarity && { rarity, isSure: each, isOrdinary: true };
        }, CHOICES);
    /**
     * What comes from a queue in place of something usual, if it fits. It uses up as much as that would have, or more
     * if it is worth more, so that a cheap one leaves no room for another thing.
     */
    const swapForQueued = (usual: NonNullable<Rolled>, atLeast: Rarity): NonNullable<Rolled> => {
        const receiver = getReceiver(items.length);
        const worthOf = (item: Omit<Item, 'id'>) => getItemWorth(receiver.content, item);
        const item = rollQueued(
            ...([table, receiver, level, rng] as const),
            (one) =>
                ORDER.indexOf(getRarity(one)) >= ORDER.indexOf(atLeast) &&
                fits({ worth: worthOf(one) }),
        );
        return item ? { item, worth: Math.max(usual.worth, worthOf(item)) } : usual;
    };
    const start = (): Rolled => {
        if (!('atLeast' in first)) return roll(planGiven(first, level));
        const usual = rollFirst(first.atLeast);
        return usual && swapForQueued(usual, first.atLeast);
    };
    const goOn = (): Rolled => {
        const isMemento = getNextFloat(rng) < getAtLevel(mementoShare, level);
        const usual = isMemento ? rollFitting(() => 'memento', 1) : rollNext();
        if (!usual || !fits(usual)) return undefined;
        return isMemento ? usual : swapForQueued(usual, 'common');
    };
    for (let next = start(); next; next = goOn()) {
        items.push(next.item);
        left -= next.worth;
        if (items.length >= getAtLevel(most, level)) break;
    }
    return items;
}

/** Rolls everything that a member of a unit of a rank drops, or a unit of one. */
function rollRank(
    table: RiftLoot,
    rank: LootRank,
    level: number,
    rng: Rng,
    part: UnitPart,
    getReceiver: GetReceiver,
): Omit<Item, 'id'>[] {
    if (rank.budget) return part.isLast ? fillBudget(table, rank, level, rng, getReceiver) : [];
    const items: Omit<Item, 'id'>[] = [];
    for (const planned of planLoot(table, rank, level, rng, part)) {
        const receiver = getReceiver(items.length);
        const { content, canWear } = receiver;
        const [usual] = rollDropped(content, table, planned, level, rng, canWear);
        if (!usual) continue;
        const isOrdinary = planned !== 'memento' && planned.isOrdinary;
        items.push((isOrdinary && rollQueued(table, receiver, level, rng)) || usual);
    }
    return items;
}

/**
 * Rolls what a member of a unit of a rank drops, or a unit of one: how many, of which kinds and
 * rarities, and their affixes. Units of any size drop the same on average. `canWear` is about whom it
 * is for, and what comes from the queue of the `owner` is gone from there.
 */
export function rollLoot(
    content: Content,
    table: RiftLoot,
    rank: LootRank,
    level: number,
    rng: Rng,
    part: UnitPart = WHOLE,
    canWear: CanWear = () => true,
    owner?: Queued,
): Omit<Item, 'id'>[] {
    return rollRank(table, rank, level, rng, part, () => ({ content, canWear, owner }));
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
    const planned = { rarity: rarity ?? any.rarity, isSure: false, isOrdinary: true };
    const roll = (unique: number) =>
        rollPlanned(content, { ...planned, unique }, level, rng, canWear, { isWanted })[0];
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
        const { rift } = world;
        if (!content.loot || !rift) return;
        const difficulty = getDifficulty(content.rift ?? {}, rift);
        const table: RiftLoot = { ...content.loot, tierOdds: difficulty?.def.tierOdds };
        const { rng } = world;
        const level = getItemLevel(rift);
        const players = world.actors.filter((actor) => isPlayer(content, actor));
        const inside = players.filter((player) => isInside(rift.dungeon, player.position));
        const findOwner = (id: number | undefined) => players.find((player) => player.id === id);
        const getReceiverFor = (id: number | undefined): Receiver => {
            const owner = findOwner(id);
            // For whoever comes by.
            if (!owner) return { content, canWear: () => true };
            return {
                content: openFor(content, owner.kind),
                canWear: (def) => canEverWear(content, owner, def),
                owner,
            };
        };
        const land = (items: readonly { item: Omit<Item, 'id'>; owner: number | undefined }[]) => {
            if (items.length === 0) return;
            loot.drop(
                items.map(({ item }) => item),
                position,
                items.map(({ owner }) => owner),
                { ...options, unidentified: true },
            );
        };
        if (rank.each) {
            land(
                inside.flatMap(({ id }) => {
                    const receiver = getReceiverFor(id);
                    const items = rollRank(table, rank, level, rng, part, () => receiver);
                    return items.map((item) => ({ item, owner: id }));
                }),
            );
            return;
        }
        const goRound = (count: number) =>
            takeTurns(
                world.lootTurns ?? [],
                players.map(({ id }) => id),
                inside.map(({ id }) => id),
                count,
            );
        // Whom it is for comes first, because what it is depends on what they can wear.
        const items = rollRank(table, rank, level, rng, part, (index) =>
            getReceiverFor(goRound(index + 1).owners[index]),
        );
        if (items.length === 0) return;
        const { owners, turns } = goRound(items.length);
        world.lootTurns = turns;
        land(items.map((item, index) => ({ item, owner: owners[index] })));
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
