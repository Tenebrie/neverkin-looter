import type { Move } from '../../../../sim/vfx.ts';

/**
 * How long the parts of a move take when nobody hurries, in seconds: up to where it is ready to strike,
 * how long it nearly stands still there, from there to the hit, and all that follows.
 *
 * A skill has the last word on how long its wind-up and its recovery are. These share out the wind-up.
 */
export interface MoveTimes {
    raise: number;
    hold: number;
    strike: number;
    recover: number;
}

const QUICK: MoveTimes = { raise: 0.16, hold: 0.05, strike: 0.09, recover: 0.32 };
const USUAL: MoveTimes = { raise: 0.18, hold: 0.1, strike: 0.1, recover: 0.36 };
const HEAVY: MoveTimes = { raise: 0.26, hold: 0.16, strike: 0.1, recover: 0.5 };
/** One after another, without a rest. */
const BOXING: MoveTimes = { raise: 0.1, hold: 0.02, strike: 0.08, recover: 0.22 };
/** Several strikes, or a whole turn, all of it after the first hit. */
const LONG: MoveTimes = { ...USUAL, recover: 0.72 };
/** Something gentle, which nobody snaps at. */
const SOFT: MoveTimes = { raise: 0.2, hold: 0.06, strike: 0.14, recover: 0.5 };

/** `npm run moves:show` has a slider for each. */
export const moveTimes: Readonly<Record<Move, MoveTimes>> = {
    thrust: USUAL,
    slash: USUAL,
    backslash: USUAL,
    overhead: HEAVY,
    powerStrike: HEAVY,
    jab: QUICK,
    lowJab: QUICK,
    lunge: USUAL,
    risingCut: USUAL,
    risingCutBack: USUAL,
    // Those that turn on the way to the hit flow through it, without a pause halfway around.
    whirl: { raise: 0.18, hold: 0, strike: 0.18, recover: 0.72 },
    flurry: LONG,
    plunge: { ...HEAVY, raise: 0.32, recover: 0.81 },

    quickShot: QUICK,
    wideShot: USUAL,
    wideShotBack: USUAL,
    powerShot: { ...HEAVY, recover: 0.73 },
    burst: LONG,
    skyShot: { ...USUAL, raise: 0.26, hold: 0.2 },
    lowShot: { ...USUAL, hold: 0.26 },
    turningShot: { raise: 0.32, hold: 0, strike: 0.28, recover: 0.5 },
    turningShotBack: { raise: 0.32, hold: 0, strike: 0.28, recover: 0.5 },

    deal: QUICK,
    flourish: USUAL,
    lash: USUAL,
    lashBack: USUAL,
    wideLash: USUAL,
    boop: BOXING,
    boopRight: BOXING,
    boopLeft: BOXING,
    stitch: QUICK,
    pirouette: LONG,
    curtsy: { ...SOFT, recover: 0.8 },
    invite: SOFT,
    glide: SOFT,
    toss: USUAL,
    kick: { raise: 0.42, hold: 0, strike: 0.15, recover: 0.65 },
    leap: { raise: 0.2, hold: 0.04, strike: 0.08, recover: 0.6 },
    cast: USUAL,
    castBack: USUAL,
    castOnSelf: SOFT,
    raise: SOFT,
    channel: { ...SOFT, recover: 2.5 },
    groundSlam: HEAVY,
    pull: USUAL,
    lob: USUAL,
    command: USUAL,
    guard: { ...QUICK, recover: 1.2 },
};
