import type { LootTable } from '../sim/api.ts';

/**
 * What units of monsters and chests in the rift drop, a first guess to tune in play, see
 * `docs/progression.md`. Kinds drop by their own `drop` weight. Only the step up gives rares, and
 * only the boss legendaries and uniques.
 */
export const dropTable = {
    ordinary: { chance: 0.18, mementos: 0.08 },
    ranks: {
        elite: { chance: 0.5, steps: 1, mementos: 0.25 },
        titled: { sure: 1, chance: 0.35, steps: 1, mementos: 0.5 },
        sideChest: { sure: 3, steps: 1, mementos: 1, each: true },
        boss: {
            given: [{ rarity: 'rare' }, { rarity: 'legendary', full: true, unique: 0.3 }],
            mementos: 2,
            each: true,
        },
    },
    rarities: { common: 80, magic: 20, rare: 0, legendary: 0 },
    step: { share: 0.5, upTo: 'rare' },
} satisfies LootTable;

/** What a monster's kind or buff, or a chest, can say it drops, see `ActorDef.loot`. */
export type LootRankName = keyof typeof dropTable.ranks;
