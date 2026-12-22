import type { LootTable } from '../sim/api.ts';

/**
 * What monsters in the rift drop, a first guess to tune in play, see `docs/itemDesign.md`. Kinds
 * drop by their own `drop` weight. Each step up moves half of the common and magic weights up by one
 * rarity, and legendaries stay as rare as they are.
 */
export const dropTable = {
    ordinary: { chance: 0.08 },
    ranks: {
        elite: { chance: 0.35, steps: 1 },
        titled: { sure: 1, chance: 0.35, steps: 2 },
        // Until the boss's own drop replaces it.
        boss: { sure: 2, steps: 2, atLeast: { rarity: 'rare', count: 1 } },
    },
    rarities: { common: 55, magic: 32, rare: 11, legendary: 2 },
    step: { share: 0.5, upTo: 'rare' },
} satisfies LootTable;

/** What a monster's kind or buff can say it drops, see `ActorDef.loot`. */
export type LootRankName = keyof typeof dropTable.ranks;
