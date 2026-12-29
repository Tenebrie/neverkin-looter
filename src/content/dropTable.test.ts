import { describe, expect, it } from 'vitest';
import { getRarity, isUnique } from '../sim/affixes.ts';
import { isGrown } from '../sim/grownItems.ts';
import { createRng } from '../sim/rng.ts';
import type { LootBudget, LootRank } from '../sim/monsterDrops.ts';
import { canEverWear } from '../sim/content.ts';
import { getAtLevel, getLootRank, getRarityWeights, rollLoot } from '../sim/monsterDrops.ts';
import type { ItemDef } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import { getItemWorth } from '../sim/itemWorth.ts';
import { items } from './allItems.ts';
import { outfits } from './allOutfits.ts';
import { dropTable } from './dropTable.ts';
import { content } from './gameContent.ts';
import { riftLevels } from './riftLevels.ts';

it('drops every kind of item but what grows on a body, outfit pieces among them, and the curios as uniques', () => {
    for (const { kinds } of Object.values(outfits))
        for (const kind of kinds) expect(isGrown(content, kind), kind).toBe(false);
    for (const [kind, { drop, dropLevels, memento }] of Object.entries<ItemDef>(items)) {
        // What belongs to levels that rifts don't reach yet is only for trying it on.
        const isOutOfReach = (dropLevels?.from ?? 1) > riftLevels.highest;
        if (isGrown(content, kind) || isOutOfReach) expect(drop, kind).toBeUndefined();
        else expect(memento?.drop ?? drop, kind).toBeGreaterThan(0);
    }
    expect(isUnique(items.thermos)).toBe(true);
});

/** What a rank drops in many tries, without its mementos. */
const rollMany = (rank: LootRank, level: number) => {
    const rng = createRng(level);
    return Array.from({ length: 400 }, () => rollLoot(content, dropTable, rank, level, rng))
        .flat()
        .filter(({ kind }) => !getItemDef(content, kind).memento);
};

it.each([
    [1, 3],
    [2, 4],
    [3, 4],
    [4, 5],
    [5, 5],
    [6, 6],
    [10, 6],
])(
    'has the boss of level %i give everyone one item with %i affixes, or a unique',
    (level, count) => {
        const { boss } = dropTable.ranks;
        expect(boss.each).toBe(true);
        const items = rollMany(boss, level);
        expect(items).toHaveLength(400);
        // Some always have their own, however many that is.
        const rolled = items.filter(
            ({ kind }) => (getItemDef(content, kind).inherent?.length ?? 0) <= count,
        );
        expect(new Set(rolled.map(({ affixes = [] }) => affixes.length))).toEqual(new Set([count]));
        const uniques = items.filter(({ kind }) => isUnique(getItemDef(content, kind)));
        expect(Math.abs(uniques.length / 400 - 0.3)).toBeLessThan(0.08);
    },
);

it('goes from common and magic items in the first rift to no common ones in the last', () => {
    const { elite, titled, sideChest } = dropTable.ranks;
    for (const rank of [{ chance: 1 }, { ...elite, chance: 1 }, titled, sideChest]) {
        const raritiesAt = (level: number) => new Set(rollMany(rank, level).map(getRarity));
        expect(raritiesAt(1)).toEqual(new Set(['common', 'magic']));
        expect(raritiesAt(10)).not.toContain('common');
    }
    const commonAt = (level: number) => getRarityWeights(dropTable, level).common;
    for (let level = 2; level <= 10; level++)
        expect(commonAt(level)).toBeLessThan(commonAt(level - 1));
});

it('gives elites, titled monsters and the boss ranks of their own', () => {
    const buff = { stacks: 1, ticksLeft: Infinity, source: 0 };
    const rank = (kind: string, buffs: string[]) =>
        getLootRank(
            content,
            dropTable,
            kind,
            Object.fromEntries(buffs.map((name) => [name, buff])),
        );
    expect(rank('grunt', ['crowded'])).toBe(dropTable.ordinary);
    expect(rank('grunt', ['magic', 'volatile'])).toBe(dropTable.ranks.elite);
    expect(rank('brute', ['rare', 'warding'])).toBe(dropTable.ranks.titled);
    expect(rank('unhugged', ['crowded'])).toBe(dropTable.ranks.boss);
});

it.each(['warden', 'hexdealer'] as const)('gives a %s only what they can wear for sure', (kind) => {
    const canWear = (def: ItemDef) => canEverWear(content, { kind }, def);
    const { boss, sideChest } = dropTable.ranks;
    const rng = createRng(4);
    for (const rank of [boss, sideChest]) {
        for (let index = 0; index < 200; index++) {
            const dropped = rollLoot(
                ...[content, dropTable, rank, 1, rng, undefined, canWear],
            ).filter(({ kind }) => !getItemDef(content, kind).memento);
            if (rank === boss) expect(dropped).toHaveLength(1);
            else expect(dropped).not.toHaveLength(0);
            for (const item of dropped)
                expect(canWear(items[item.kind as keyof typeof items]), item.kind).toBe(true);
        }
    }
});

const LEVELS = Array.from({ length: 10 }, (_, index) => index + 1);
/** What a rank drops each time, in many tries. */
const rollEach = (rank: LootRank, level: number) => {
    const rng = createRng(level);
    return Array.from({ length: 100 }, () => rollLoot(content, dropTable, rank, level, rng));
};
const isMemento = ({ kind }: { kind: string }) => getItemDef(content, kind).memento !== undefined;

describe.each(['titled', 'sideChest'] as const)('the budget of %s', (name) => {
    const rank = dropTable.ranks[name];
    const { worth, most }: LootBudget = rank.budget;

    it.each(LEVELS)('is spent at level %i, and never by much more, on a few things', (level) => {
        const drops = rollEach(rank, level);
        const budget = getAtLevel(worth, level);
        const worths = drops.map((items) =>
            items.reduce((sum, item) => sum + getItemWorth(content, item), 0),
        );
        expect(Math.max(...worths)).toBeLessThanOrEqual(budget * 1.25);
        const average = worths.reduce((sum, one) => sum + one, 0) / worths.length;
        expect(Math.abs(average / budget - 1)).toBeLessThan(0.15);
        const counts = drops.map(({ length }) => length);
        expect(Math.max(...counts)).toBeLessThanOrEqual(getAtLevel(most, level));
        // One good thing at times, and several modest ones at others.
        expect(new Set(counts).size).toBeGreaterThan(1);
    });
});

it('has a rare always drop an item, which is never only a common one', () => {
    for (const level of LEVELS)
        for (const [first] of rollEach(dropTable.ranks.titled, level)) {
            expect(first && isMemento(first)).toBe(false);
            expect(getRarity(first ?? {})).not.toBe('common');
        }
});

it('has more threads than all other mementos together, as every affix takes one', () => {
    for (const level of LEVELS) {
        const mementos = rollEach({ mementos: { 1: 10 } }, level).flat();
        const threads = mementos.filter(({ kind }) => kind.endsWith('Thread'));
        const share = threads.length / mementos.length;
        expect(share, `level ${level}`).toBeGreaterThan(0.55);
        expect(share, `level ${level}`).toBeLessThan(0.7);
    }
});

it('leaves mementos to later rifts that are of no use yet', () => {
    const ranks = [{ mementos: { 1: 1 } }, ...Object.values(dropTable.ranks)];
    const early = LEVELS.flatMap((level) =>
        ranks
            .flatMap((rank) => rollEach(rank, level).flat())
            .filter(({ kind }) => {
                const { dropsFrom = 1 } = getItemDef(content, kind).memento ?? {};
                return dropsFrom > level;
            }),
    );
    expect(early).toEqual([]);
    const { whiteThread, blueThread, yellowThread, orangeThread } = items;
    const threads = [whiteThread, blueThread, yellowThread, orangeThread];
    expect(threads.map(({ memento }) => memento?.dropsFrom)).toEqual([1, 1, 2, 5]);
});
