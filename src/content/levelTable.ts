import type { LevelTable } from '../sim/api.ts';
import type { LootRankName } from './dropTable.ts';
import { getRiftsUntil } from './levelPace.ts';

/** The highest level of players, as of rifts. */
const HIGHEST = 10;
/** What a whole rift gives, boss included, at any level. `levelTable.test.ts` measures that it still does. */
export const EXPERIENCE_PER_RIFT = 1000;

/** How players level up, at the pace of `levelPace.ts`. */
export const levelTable = {
    thresholds: Array.from({ length: HIGHEST - 1 }, (_, index) =>
        Math.round(getRiftsUntil(index + 2) * EXPERIENCE_PER_RIFT),
    ),
    worth: {
        ordinary: 11,
        ranks: { elite: 30, titled: 50, boss: 185 } satisfies Partial<Record<LootRankName, number>>,
    },
} satisfies LevelTable;
