import { overhead, powerStrike } from './melee/heavyMoves.ts';
import { backslash, slash } from './melee/slashMoves.ts';
import { jab, lowJab, lunge, thrust } from './melee/thrustMoves.ts';
import type { MeleeMoves } from './moveTypes.ts';

/** Every move for melee weapons. The names are in `MOVES` of `src/sim/vfx.ts`. */
export const meleeMoves: MeleeMoves = {
    thrust,
    slash,
    backslash,
    overhead,
    powerStrike,
    jab,
    lowJab,
    lunge,
};
