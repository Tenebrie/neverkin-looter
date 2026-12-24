import type { FreeMove as FreeMoveName } from '../../../../sim/vfx.ts';
import { kick, leap, toss } from './free/athleticMoves.ts';
import { boop, boopLeft, boopRight } from './free/boxingMoves.ts';
import { deal, flourish } from './free/cardMoves.ts';
import { cast, castBack, castOnSelf, channel, raise } from './free/castMoves.ts';
import { curtsy, glide, invite, pirouette } from './free/danceMoves.ts';
import { groundSlam, lob, pull } from './free/forceMoves.ts';
import { command, guard } from './free/stanceMoves.ts';
import { lash, lashBack, stitch, wideLash } from './free/threadMoves.ts';
import type { FreeMove } from './moveTypes.ts';

/** Every move that doesn't use the weapon. The names are in `MOVES` of `src/sim/vfx.ts`. */
export const freeMoves: Readonly<Record<FreeMoveName, FreeMove>> = {
    deal,
    flourish,
    lash,
    lashBack,
    wideLash,
    boop,
    boopRight,
    boopLeft,
    stitch,
    pirouette,
    curtsy,
    invite,
    glide,
    toss,
    kick,
    leap,
    cast,
    castBack,
    castOnSelf,
    raise,
    channel,
    groundSlam,
    pull,
    lob,
    command,
    guard,
};
