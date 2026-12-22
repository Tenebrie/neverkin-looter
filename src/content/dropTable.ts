import type { LootTable } from '../sim/api.ts';

/**
 * What monsters in the rift drop, a first guess to tune in play, see `docs/itemDesign.md`. Kinds
 * drop by their own `drop` weight. Each step up moves half of the common and magic weights up by one
 * rarity, and legendaries stay as rare as they are. The boss always drops a legendary with 3
 * prefixes and 3 suffixes, and sometimes a unique, which rolls 1 or 2 affixes.
 */
export const dropTable = {
    ordinary: { chance: 0.08 },
    ranks: {
        elite: { chance: 0.35, steps: 1 },
        titled: { sure: 1, chance: 0.35, steps: 2 },
        boss: { sure: 1, atLeast: { rarity: 'legendary', count: 1 }, full: true, unique: 0.3 },
    },
    rarities: { common: 55, magic: 32, rare: 11, legendary: 2 },
    step: { share: 0.5, upTo: 'rare' },
    uniques: 'magic',
} satisfies LootTable;

/** What a monster's kind or buff can say it drops, see `ActorDef.loot`. */
export type LootRankName = keyof typeof dropTable.ranks;
