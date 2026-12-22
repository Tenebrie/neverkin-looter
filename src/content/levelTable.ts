import type { LevelTable } from '../sim/api.ts';
import type { LootRankName } from './dropTable.ts';

/**
 * How players level up, a first guess to tune in play, see `docs/progression.md`. The first
 * level comes a few rooms into the first rift, for about 30% of it, and the second early in the next,
 * for about 80% more. Those are parts of what a whole rift gives, boss included.
 * `levelTable.test.ts` measures that, and says what they should be when rifts have changed.
 */
export const levelTable = {
    thresholds: [320, 1120],
    worth: {
        ordinary: 10,
        ranks: { elite: 30, titled: 60, boss: 150 } satisfies Partial<Record<LootRankName, number>>,
    },
} satisfies LevelTable;
