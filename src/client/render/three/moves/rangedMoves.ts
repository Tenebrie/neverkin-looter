import type { RangedMoves } from './moveTypes.ts';
import { burst } from './ranged/burstMoves.ts';
import { lowShot } from './ranged/lowMoves.ts';
import { powerShot, quickShot } from './ranged/shotMoves.ts';
import { skyShot } from './ranged/skyMoves.ts';
import { turningShot, turningShotBack } from './ranged/turningMoves.ts';
import { wideShot, wideShotBack } from './ranged/wideMoves.ts';

/** Every move for ranged weapons. The names are in `MOVES` of `src/sim/vfx.ts`. */
export const rangedMoves: RangedMoves = {
    quickShot,
    wideShot,
    wideShotBack,
    powerShot,
    burst,
    skyShot,
    lowShot,
    turningShot,
    turningShotBack,
};
