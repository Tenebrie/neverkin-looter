import { ramp } from './loftShapes.ts';
import type { PersonBuild } from './personBuild.ts';
import { JOINTS } from './personShapes.ts';
import type { FootPose, FootShape, Gait } from './walkingFeet.ts';

// How people walk and run in shoes, which don't bend: they land on the heel, roll onto all of the sole, and leave over
// the toes. Lengths are in metres, measured from the ankle.

/** How high an ankle is over the sole, and how far that reaches behind it and ahead, in any shoe. */
const ANKLE = JOINTS.hip - JOINTS.leg * 2;
const SOLE = { heel: 0.08, toes: 0.195 };
/** How far it is from the ankle to the tip of the sole, and how far down that points. */
const TO_TOES = { far: Math.hypot(ANKLE, SOLE.toes), angle: Math.atan2(SOLE.toes, ANKLE) };
/** How far a foot hangs on its way, in radians, where `FootPose.fold` is 1. */
const HANGS = 0.55;

/** How far a sole is tipped over its toes that has its ankle this much higher, in radians. */
const getRolled = (roll: number) =>
    TO_TOES.angle - Math.acos(Math.min(1, (roll + ANKLE) / TO_TOES.far));

/** How far below the ankle a sole reaches that is tipped this far, with its toes down. */
const getDepth = (tilt: number) =>
    ANKLE * Math.cos(tilt) + Math.max(SOLE.toes * Math.sin(tilt), -SOLE.heel * Math.sin(tilt));

const getTilt = ({ roll, fold, tip }: Readonly<FootPose>) => getRolled(roll) + HANGS * fold - tip;

const SHOES: FootShape = {
    limits: { turn: 0.8, ball: 0.1, away: 0.55, apart: 0.05 },
    getTilt,
    clear: (pose) => Math.max(0, getDepth(getTilt(pose)) - ANKLE),
    advance({ roll, tip }) {
        const tilt = getRolled(roll) - tip;
        const around = tilt > 0 ? SOLE.toes : -SOLE.heel;
        return around * (1 - Math.cos(tilt)) + ANKLE * Math.sin(tilt);
    },
};

/** How much heavier someone is than a slim person, from below 0 to 1, by their build. */
const getHeft = ({ shoulders, waist, hips, belly }: PersonBuild) =>
    Math.min(1, Math.max(-0.25, (shoulders * waist * hips * belly - 1) / 0.75));

/** A person's own way to walk: whoever is heavier sinks into every step, sways more, and hardly lifts their feet. */
export function createHumanGait(build: PersonBuild): Gait {
    const heft = getHeft(build);
    const [more, less] = [1 + heft * 0.5, 1 - heft * 0.2];
    /** Wider hips than shoulders swing further. */
    const swings = Math.min(1.35, Math.max(0.7, (build.hips / build.shoulders) ** 1.5)) * more;
    return {
        foot: SHOES,
        // From a jog on, both feet are off the ground in every step.
        speeds: { creep: 0.3, walk: 1.6, run: 4.6 },
        sweep: { creep: 0.24, walk: 0.62, run: 1.02 },
        carries: { creep: 0.7, walk: 0.6, run: 0.355 },
        leads: { creep: 0, walk: -0.03, run: -0.12 },
        getHeight: (far, speed) =>
            (0.05 + 0.05 * ramp(speed, 0.6, 1.8) + 0.24 * ramp(speed, 2, 6.8)) *
            // Also if it only goes along with someone who turns back, as the ground goes by under it then.
            ramp(far + speed * 0.15, 0, 0.45) *
            less,
        early: { creep: 0, walk: 0.45, run: 0.8 },
        // Only in a run, as toes would brush over the ground in lower steps.
        folds: { from: 0.16, all: 0.34 },
        turnedOut: 0.06,
        roll: { high: { creep: 0.03, walk: 0.1, run: 0.125 }, from: 0.45, reaches: true },
        tip: { creep: 0.05, walk: 0.32, run: 0.14 },
        backwards: 0.72,
        settles: 90,
        stretch: 0.985,
        low: { walk: 0.045, run: 0.045 },
        bounce: { walk: 0.014 * more, run: 0.038 * more },
        peaks: { walk: 0.55, run: 0.65 },
        // Over one shoulder, so that a skirt stays on both sides of the legs.
        curled: { left: { raise: 1.2, knee: 1.9 }, right: { raise: 0.3, knee: 1.5 } },
        flung: 0,
        thrown: { keeps: 0.4, lags: 0.06, sinks: 0.35 * more },
        sway: {
            over: { creep: 0.012 * more, walk: 0.022 * more, run: 0.012 * more },
            tilt: { creep: 0.015, walk: 0.05 * swings, run: 0.045 * swings },
            turn: { creep: 0.02, walk: 0.1 * swings, run: 0.16 },
        },
    };
}
