import type { LevelTable } from '../sim/api.ts';
import type { LootRankName } from './dropTable.ts';

/**
 * How players level up, a first guess to tune in play, see `docs/progression.md`. Each threshold is
 * about 80% of what a whole rift of the level before it gives, boss included, on top of the last one.
 * `levelTable.test.ts` measures that, and says what they should be when rifts have changed.
 */
export const levelTable = {
    thresholds: [1250, 3250],
    worth: {
        ordinary: 10,
        ranks: { elite: 30, titled: 60, boss: 150 } satisfies Partial<Record<LootRankName, number>>,
    },
} satisfies LevelTable;
