import type { LootTable } from '../sim/api.ts';

/**
 * What units of monsters and chests in the rift drop, see `docs/progression.md`. Kinds drop by their own `drop`
 * weight. It grows with the level of the rift: from common and magic items to no common ones at all. Most
 * legendaries come from the boss, and all uniques. Budgets are about what ranks dropped when they went by counts.
 */
export const dropTable = {
    ordinary: { chance: 0.18, mementos: { 1: 0.11, 4: 0.15, 7: 0.185 } },
    ranks: {
        elite: { chance: 0.5, steps: 1, mementos: { 1: 0.37, 4: 0.5, 7: 0.61 } },
        titled: {
            steps: 1,
            budget: {
                worth: {
                    ...{ 1: 12, 2: 20, 3: 25, 4: 30, 5: 37, 6: 44, 7: 52, 8: 62, 9: 73, 10: 88 },
                },
                first: { atLeast: 'magic' },
                most: { 1: 3 },
                mementoShare: { 1: 0.27, 4: 0.33, 7: 0.42, 10: 0.38 },
            },
        },
        sideChest: {
            steps: 1,
            budget: {
                worth: {
                    ...{ 1: 27, 2: 44, 3: 55, 4: 67, 5: 82 },
                    ...{ 6: 98, 7: 121, 8: 142, 9: 167, 10: 194 },
                },
                first: { atLeast: 'common' },
                most: { 1: 5 },
                mementoShare: { 1: 0.2, 4: 0.28, 7: 0.35 },
            },
            each: true,
        },
        boss: {
            budget: {
                // Nothing is left for mementos in rift 1. How well its item rolled decides how many there are later.
                worth: {
                    ...{ 2: 48, 3: 51, 4: 100, 5: 115 },
                    ...{ 6: 176, 7: 188, 8: 201, 9: 215, 10: 230 },
                },
                first: { affixes: { 1: 3, 2: 4, 4: 5, 6: 6 }, unique: 0.3 },
                most: { 1: 3, 5: 4 },
                mementoShare: { 1: 1 },
            },
            each: true,
        },
    },
    rarities: [
        {
            level: 1,
            weights: { common: 80, magic: 20, rare: 0, legendary: 0 },
            stepsUpTo: 'magic',
        },
        { level: 2, weights: { common: 70, magic: 30, rare: 0, legendary: 0 }, stepsUpTo: 'rare' },
        { level: 4, weights: { common: 50, magic: 46, rare: 4, legendary: 0 }, stepsUpTo: 'rare' },
        { level: 10, weights: { common: 0, magic: 70, rare: 27, legendary: 3 }, stepsUpTo: 'rare' },
    ],
    stepShare: 0.5,
    // The second bases start at level 8, so that some are found from rift 6 on, and many in rift 7.
    higherLevels: [0.2, 0.1],
    // New players get what suits their class at first, see `ClassDef.firstLoot`.
    fromQueue: 0.75,
} satisfies LootTable;

/** What a monster's kind or buff, or a chest, can say it drops, see `ActorDef.loot`. */
export type LootRankName = keyof typeof dropTable.ranks;
