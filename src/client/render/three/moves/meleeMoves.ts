import { flurry } from './melee/flurryMove.ts';
import { cleave } from './melee/cleaveMove.ts';
import { overhead, powerStrike } from './melee/heavyMoves.ts';
import { plunge } from './melee/plungeMove.ts';
import { risingCut, risingCutBack } from './melee/risingCutMoves.ts';
import { backslash, slash } from './melee/slashMoves.ts';
import { jab, lowJab, lunge, thrust } from './melee/thrustMoves.ts';
import { whirl } from './melee/whirlMove.ts';
import type { MeleeMoves } from './moveTypes.ts';

/** Every move for melee weapons. The names are in `MOVES` of `src/sim/vfx.ts`. */
export const meleeMoves: MeleeMoves = {
    thrust,
    slash,
    backslash,
    overhead,
    cleave,
    powerStrike,
    jab,
    lowJab,
    lunge,
    risingCut,
    risingCutBack,
    whirl,
    flurry,
    plunge,
};
