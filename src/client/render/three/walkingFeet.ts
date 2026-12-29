import type { FootLimits, FootTarget, Stand } from './legs.ts';
import { createFooting } from './legs.ts';
import { ramp } from './loftShapes.ts';

// How someone walks and runs on two feet: for `createFooting`, by which each foot is put down ahead, stays there while
// the body passes over it, rolls up over its toes, and swings ahead again. All of it is the same for everyone, and the
// numbers are in their `Gait`.

/** The same thing at three speeds: creeping, walking and running. In between it is in between. */
export interface BySpeed {
    creep: number;
    walk: number;
    run: number;
}

/** What someone walks like. Lengths are in metres before `Stand.size`. */
export interface Gait {
    foot: FootShape;
    /** How fast each of the three is, in metres a second. */
    speeds: BySpeed;
    /** How far the body gets over a foot that carries it, and the share of a stride that it does. */
    sweep: BySpeed;
    carries: BySpeed;
    /** How far ahead of the hips the middle of that is. A runner lands close to under them, and leaves far behind. */
    leads: BySpeed;
    /** How high an ankle comes in a step that goes this far, and how early: 0 is halfway, and 1 as soon as it can. */
    getHeight: (far: number, speed: number) => number;
    early: BySpeed;
    /** How high a step is from which on toes close or hang on their way, and for them to do it all the way. */
    folds: { from: number; all: number };
    /** How far a foot is turned out, in radians. */
    turnedOut: number;
    /**
     * How high an ankle is over a foot that is about to leave, when it begins to rise, as a share of its time on the
     * ground, and whether a leg gets further behind by that.
     */
    roll: { high: BySpeed; from: number; reaches: boolean };
    /** How far the toes are up as a foot lands on its heel, in radians. */
    tip: BySpeed;
    /**
     * How much of a step is left backwards, for those whose feet roll from heel to toe, and then do it the other way
     * around. Others go everywhere as they go ahead.
     */
    backwards?: number;
    /** How soon a foot on the ground lies as it should, per second. */
    settles: number;
    /** How far a leg stretches at most, as a share of its length, see `reachWithLeg`. */
    stretch: number;
    /** How much lower the hips are than those of someone who stands, when they walk, and when they run besides. */
    low: { walk: number; run: number };
    /** How far hips go up and down with every step, and when they are highest, as a part of a stride. */
    bounce: { walk: number; run: number };
    peaks: { walk: number; run: number };
    /** How much further behind its hip than it left a foot may be on its way, in metres, such as in a sharp turn. */
    flung: number;
    /**
     * How much of the speed that someone loses their weight keeps for a moment, how much of what they gain it lags behind
     * by, and how far they sink by that, for every metre.
     */
    thrown: { keeps: number; lags: number; sinks: number };
    /** How far the left and the right leg are pulled up and bent in the middle of a dodge roll, in radians. */
    curled: Record<'left' | 'right', { raise: number; knee: number }>;
    /** How hips go along with every step, if they do: towards the foot that carries them, and both ways turned, in radians. */
    sway?: { over: BySpeed; tilt: BySpeed; turn: BySpeed };
}

const mix = (from: number, to: number, part: number) => from + (to - from) * part;

/** When toes fold on their way, and when they open again, as shares of it. */
const FOLDS = { from: 0.02, all: 0.32, opens: 0.66, open: 0.94 };
/** How far toes are closed while someone is in the air, and how soon a foot is as it should be there, per second. */
const LOOSE = { fold: 0.7, soon: 20 };
/** When a foot is tipped for its landing, as shares of the way there, and when it is flat, of its time on the ground. */
const TIPS = { from: 0.55, all: 0.92 };
const LANDS = 0.24;
/** A foot that lands this much before its turn is over is on time, as a part of a stride. */
const ON_TIME = 0.04;
/** How far above the ground a foot stays on its way, in metres. */
const BRUSH = 0.012;

/** What toes do. */
export interface FootPose {
    /** How far the ankle has come up while the toes are still on the ground, in metres. */
    roll: number;
    /** How far the toes are closed, or the foot hangs, from 0 to 1. */
    fold: number;
    /** How far the toes are up while the heel is on the ground, in radians. */
    tip: number;
}

/** What a foot is like. */
export interface FootShape {
    /** How high an ankle has to be, over where it is when the foot stands, for no part of it to reach into the ground. */
    clear: (pose: Readonly<FootPose>) => number;
    /** How far ahead an ankle gets by rolling up over toes that stay in place, or back over a heel that does. */
    advance: (pose: Readonly<Omit<FootPose, 'fold'>>) => number;
    /** How far the whole foot is tipped, in radians, with its toes down. */
    getTilt: (pose: Readonly<FootPose>) => number;
    limits: FootLimits;
}

/** Where a foot is, as seen from the body: x ahead, z to the right, and turned as `rotation.y`. */
export interface WalkingFoot extends FootPose {
    x: number;
    z: number;
    /** How high its ankle is over where it is when the foot stands. */
    lift: number;
    yaw: number;
}

export interface Walk {
    stand: Stand;
    step: number;
    /** How fast the body goes, in the world. */
    velocity: { x: number; y: number };
    /** How much of a stride has passed, from 0 to 1. The first foot lands as it begins. */
    phase: number;
    /** How the hips are turned from where the body faces, and how far that is about to turn, both as `rotation.y`. */
    heading: number;
    coming: number;
    /** Where feet belong while the body stands, and how far the ankle of each has come up over toes that stay there. */
    places: readonly (FootTarget & Pick<FootPose, 'roll'>)[];
    /** Where the middle between the hips is ahead of the middle of the body, and how far they are to the right for now. */
    ahead: number;
    aside: number;
    /** How far from under its hip a foot may be for a leg to reach it, before `Stand.size`. */
    reach: number;
}

/** What something is at a speed. */
export const getAt = (
    { speeds }: Pick<Gait, 'speeds'>,
    { creep, walk, run }: BySpeed,
    speed: number,
): number =>
    speed < speeds.walk
        ? mix(creep, walk, ramp(speed, speeds.creep, speeds.walk))
        : mix(walk, run, ramp(speed, speeds.walk, speeds.run));

/** How far the body gets over a foot. `along` is how much someone goes where their hips point, or -1 for backwards. */
const getSweep = (gait: Gait, speed: number, along: number): number =>
    getAt(gait, gait.sweep, speed) * mix(1, gait.backwards ?? 1, ramp(along, 0.4, -0.4));

/** How much ground both feet together cover in one stride, in the world, for someone who goes that much ahead. */
export const getStride = (gait: Gait, speed: number, along: number, size: number): number =>
    (getSweep(gait, speed, along) * size) / getAt(gait, gait.carries, speed);

/** Whether someone this fast walks, rather than only shifting. */
export const isStriding = ({ speeds }: Gait, speed: number): boolean => speed > speeds.creep;

/** `spots` are where the feet are at rest, the left one first, and `width` how far from the middle they are in a run. */
export function createWalkingFeet(
    spots: readonly { x: number; z: number }[],
    width: number,
    gait: Gait,
) {
    const { clear, advance, limits } = gait.foot;
    const footing = createFooting(spots, limits);
    const feet: WalkingFoot[] = spots.map(({ x, z }) => ({
        ...{ x, z, lift: 0, yaw: 0, roll: 0, fold: 0, tip: 0 },
    }));
    /**
     * How far each had rolled up as it left, and how high it is over the ground besides that. A step ends as it began, also
     * for someone who stops in the middle of it: how much of it goes backwards, how far it is rolled up as it lands, and how
     * early it is at its highest. A step on the spot is highest halfway, as it would brush over the ground otherwise.
     * `furthest` is how far from its hip it may be on its way.
     */
    const states = spots.map(() => ({
        ...{ rolled: 0, above: 0, back: 0, rises: 0, early: 0, furthest: 0 },
    }));
    /** How fast they go now, for how high their feet get. */
    let fast = 0;
    const getHeight = (far: number) => gait.getHeight(far, fast);
    /** How far from its hip a foot may be on its way, which counts in a stride only. */
    const getFurthest = (half: number, leads: number, speed: number) =>
        speed > 0 && half > 0 ? (half + Math.abs(leads)) * speed + gait.flung : 0;
    const targets = spots.map(({ x, z }): Required<FootTarget> => ({
        x,
        z,
        yaw: 0,
        isLoose: false,
        within: undefined,
    }));
    const hips = spots.map(() => ({ x: 0, z: 0 }));
    const until: (number | undefined)[] = spots.map(() => undefined);
    const landsIn = spots.map(() => 0);
    const goals = spots.map(() => ({ x: 0, z: 0 }));
    /** How far the phase went on in the last frame, for a foot that left before its turn. */
    let skipped = 0;
    const going = { x: 0, z: 0 };
    /** Whether another foot is on its way, so that this one has to carry them, flat on the ground. */
    const isLeftAlone = (index: number) => {
        for (let other = 0; other < feet.length; other++)
            if (other !== index && (footing.feet[other]?.done ?? 1) < 1) return true;
        return false;
    };

    return {
        feet: feet as readonly Readonly<WalkingFoot>[],
        /**
         * How far the feet were ahead of their phase in the last frame, as a part of a stride. Whoever turns back or is thrown
         * has to lift a foot before its turn, and everything goes on from there.
         */
        getSkipped: () => skipped,
        update({
            stand,
            step,
            velocity,
            phase,
            heading,
            coming,
            places,
            ahead,
            aside,
            reach,
        }: Walk): void {
            const { turn, size } = stand;
            const speed = Math.hypot(velocity.x, velocity.y);
            fast = speed;
            const strides = isStriding(gait, speed);
            const carries = getAt(gait, gait.carries, speed);
            Object.assign(going, { x: velocity.x, z: velocity.y });
            /** Which way they go, as seen from the body, and how far a foot is ahead of its hip as it lands. */
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            const [wayX, wayZ] = [
                velocity.x * cos - velocity.y * sin,
                velocity.x * sin + velocity.y * cos,
            ];
            const along = strides
                ? (wayX * Math.cos(heading) - wayZ * Math.sin(heading)) / speed
                : 1;
            /** How much a foot rolls from its heel to its toes, and the other way around. */
            const [onwards, back] = gait.backwards
                ? [Math.max(0, along), Math.max(0, -along)]
                : [1, 0];
            const half = strides ? getSweep(gait, speed, along) / 2 / speed : 0;
            const leads = strides ? (getAt(gait, gait.leads, speed) * onwards) / speed : 0;
            const tips = strides ? getAt(gait, gait.tip, speed) : 0;
            /** How long a stride takes, in seconds. */
            const stride = strides ? getStride(gait, speed, along, size) / speed : 0;
            const shares = spots.map((_, index) => (((phase + index / 2) % 1) + 1) % 1);
            for (const [index, target] of targets.entries()) {
                const [place, hip, own = 0] = [places[index], hips[index], shares[index]];
                if (!place || !hip) continue;
                const side = index === 0 ? -1 : 1;
                hip.x = ahead + Math.sin(heading) * side * width;
                hip.z = Math.cos(heading) * side * width;
                target.isLoose = place.isLoose ?? false;
                target.within = strides ? undefined : place.within;
                target.yaw = heading - side * gait.turnedOut;
                const isItsTurn = strides && own >= carries;
                landsIn[index] = (1 - own) * stride;
                until[index] = isItsTurn ? landsIn[index] : undefined;
                // Ahead of its hip as it lands, and as far behind as it leaves.
                const part = isItsTurn ? 1 : 1 - (2 * own) / carries;
                const isStriding = strides && !target.isLoose;
                const goal = goals[index]!;
                goal.x = hip.x + wayX * (half + leads);
                goal.z = hip.z + wayZ * (half + leads);
                target.x = isStriding ? hip.x + wayX * (half * part + leads) : place.x;
                target.z = isStriding ? hip.z + wayZ * (half * part + leads) : place.z;
            }
            const [swings, stands] = [(1 - carries) * stride, carries * stride];
            footing.update(stand, step, targets, {
                ...{ coming, heading },
                strides: strides
                    ? {
                          velocity: going,
                          until,
                          lands: landsIn,
                          goals,
                          swings,
                          stands,
                          reach,
                          hips,
                          getHeight,
                      }
                    : undefined,
            });

            const [early, landed] = [footing.getEarly(), footing.getLanded()];
            const leaves = early === undefined ? 0 : carries - (shares[early] ?? 0);
            const lands = landed === undefined ? 0 : 1 - (shares[landed] ?? 1);
            // Frames may be as long as a good part of a stride.
            const isEarly = lands * stride > ON_TIME * stride + step;
            skipped = Math.max(0, leaves, isEarly ? lands : 0);
            const settling = Math.exp(-step * gait.settles);
            for (const [index, foot] of feet.entries()) {
                const [at, state, target] = [footing.feet[index], states[index], targets[index]];
                if (!at || !state || !target) continue;
                const { done, high } = at;
                foot.yaw = at.yaw;
                if (strides) {
                    state.back = back;
                    state.rises = getAt(gait, gait.roll.high, speed) * back;
                } else if (done >= 1) [state.back, state.rises] = [0, 0];
                // Whoever has stopped puts it down flat.
                else state.rises *= Math.exp(-step * LOOSE.soon);
                if (done >= 1) {
                    state.early = strides ? getAt(gait, gait.early, speed) : 0;
                    state.furthest = 0;
                }
                state.furthest = Math.max(state.furthest, getFurthest(half, leads, speed));
                if (target.isLoose) {
                    const part = 1 - Math.exp(-step * LOOSE.soon);
                    foot.roll *= 1 - part;
                    foot.tip *= 1 - part;
                    foot.fold += (LOOSE.fold - foot.fold) * part;
                    state.above = at.lift;
                } else if (done >= 1) {
                    // Flat for the first half of its time, and then the ankle comes up over toes that stay.
                    // One that is down before its turn waits as it landed.
                    const isWaiting = !strides || until[index] !== undefined;
                    const share = isWaiting ? 0 : (shares[index] ?? 0) / carries;
                    const resting = strides || isLeftAlone(index) ? 0 : (places[index]?.roll ?? 0);
                    const { high, from } = gait.roll;
                    // What comes down first is down soon, and what leaves last comes up later.
                    // One that landed late has been down for a shorter time than its share says.
                    const down = Math.min(share, at.stood / Math.max(1e-6, stands));
                    const [lands, leaves] = [1 - ramp(down, 0, LANDS), ramp(share, from, 1)];
                    const rises = getAt(gait, high, speed) * ramp(speed, 0, 1.2);
                    const wanted = resting + rises * leaves * onwards;
                    const first = strides ? rises * lands * back : 0;
                    foot.roll += (Math.max(wanted, first) - foot.roll) * (1 - settling);
                    foot.fold *= settling;
                    const heel = tips * lands * onwards;
                    foot.tip = Math.max(
                        Math.min(foot.tip, Math.max(heel, foot.tip * settling)),
                        tips * leaves * back,
                    );
                    // After a jump there may be some way left to the ground.
                    state.above *= settling;
                    state.rolled = foot.roll;
                } else {
                    const resting = strides || isLeftAlone(index) ? 0 : (places[index]?.roll ?? 0);
                    foot.roll =
                        state.rolled * (1 - ramp(done, 0, 0.35)) +
                        resting * ramp(done, 0.6, 1) +
                        state.rises * ramp(done, TIPS.from, TIPS.all);
                    foot.fold =
                        ramp(done, FOLDS.from, FOLDS.all) *
                        (1 - ramp(done, FOLDS.opens, FOLDS.open)) *
                        ramp(high, gait.folds.from, gait.folds.all) *
                        (1 - state.back);
                    foot.tip = Math.max(
                        tips * onwards * ramp(done, TIPS.from, TIPS.all),
                        foot.tip * settling,
                    );
                    // Up quickly, and down onto the ground softly.
                    state.above = Math.max(
                        state.above * settling,
                        high * Math.sin(Math.PI * done * (1 + state.early * (1 - done))),
                    );
                }
                const brush = Math.min(BRUSH, state.above);
                // Toes that are up have the heel further down, which comes on top of how high the foot is on its way.
                const heel = clear({ roll: 0, fold: 0, tip: foot.tip });
                foot.lift = Math.max(state.above + foot.roll + heel, clear(foot) + brush);
                const over = advance(foot);
                foot.x = at.x + Math.cos(foot.yaw) * over;
                foot.z = at.z - Math.sin(foot.yaw) * over;
                const hip = hips[index];
                if (done >= 1 || state.furthest === 0 || !hip) continue;
                const middle = hip.z + aside;
                const far = Math.hypot(foot.x - hip.x, foot.z - middle);
                const held = Math.min(1, state.furthest / Math.max(far, 1e-6));
                foot.x = hip.x + (foot.x - hip.x) * held;
                foot.z = middle + (foot.z - middle) * held;
            }
        },
    };
}
