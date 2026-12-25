import type { LootTable } from '../sim/api.ts';

/**
 * What units of monsters and chests in the rift drop, see `docs/progression.md`. Kinds drop by their own `drop`
 * weight. It grows with the level of the rift: from common and magic items to no common ones at all. Most
 * legendaries come from the boss, and all uniques.
 */
export const dropTable = {
    ordinary: { chance: 0.18, mementos: { 1: 0.03, 4: 0.05, 7: 0.08 } },
    ranks: {
        elite: { chance: 0.5, steps: 1, mementos: { 1: 0.1, 4: 0.17, 7: 0.25 } },
        titled: { sure: 1, chance: 0.35, steps: 1, mementos: { 1: 0.2, 4: 0.35, 7: 0.5 } },
        sideChest: { sure: 3, steps: 1, mementos: { 1: 0.25, 4: 0.6, 7: 1 }, each: true },
        boss: {
            given: [{ affixes: { 1: 3, 2: 4, 4: 5, 6: 6 }, unique: 0.3 }],
            mementos: { 2: 1, 5: 2 },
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
} satisfies LootTable;

/** What a monster's kind or buff, or a chest, can say it drops, see `ActorDef.loot`. */
export type LootRankName = keyof typeof dropTable.ranks;
