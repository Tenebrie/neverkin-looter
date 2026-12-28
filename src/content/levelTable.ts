import type { LevelTable } from '../sim/api.ts';
import { getPowerFactor } from '../sim/api.ts';
import type { LootRankName } from './dropTable.ts';
import { getRiftsUntil } from './levelPace.ts';

/** The highest level of players, as of rifts. */
const HIGHEST = 10;
/** What a whole rift gives, boss included, at any level. `levelTable.test.ts` measures that it still does. */
export const EXPERIENCE_PER_RIFT = 1000;

/** How much more a rift gives that is 1 to 7 levels above someone, and how much less one as far below them (the user). */
const DISTANCE = [0.05, 0.1, 0.2, 0.4, 0.6, 0.8, 1];

/** How players level up, at the pace of `levelPace.ts`. */
export const levelTable = {
    thresholds: Array.from({ length: HIGHEST - 1 }, (_, index) =>
        Math.round(getRiftsUntil(index + 2) * EXPERIENCE_PER_RIFT),
    ),
    distance: DISTANCE,
    // Exactly as monsters hit harder, so that nobody gets frailer from one level to the next (the user).
    health: getPowerFactor,
    worth: {
        // Close together, as early rifts have few with a rank, and are worth as much as later ones.
        ordinary: 14,
        ranks: { elite: 20, titled: 35, boss: 190 } satisfies Partial<Record<LootRankName, number>>,
    },
} satisfies LevelTable;
