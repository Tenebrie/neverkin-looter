import type { RangedMoves } from './moveTypes.ts';
import { powerShot, quickShot } from './ranged/shotMoves.ts';
import { wideShot, wideShotBack } from './ranged/wideMoves.ts';

/** Every move for ranged weapons. The names are in `MOVES` of `src/sim/vfx.ts`. */
export const rangedMoves: RangedMoves = {
    quickShot,
    wideShot,
    wideShotBack,
    powerShot,
};
