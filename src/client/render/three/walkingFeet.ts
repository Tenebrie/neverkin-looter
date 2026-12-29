import type { FootLimits, FootTarget, Stand } from './legs.ts';
import { createFooting } from './legs.ts';
import { ramp } from './loftShapes.ts';

// How someone walks and runs on feet with long toes: a gait for `createFooting`, by which each foot is put down ahead,
// stays there while the body passes over it, rolls up over its toes, and closes them on its way.

const mix = (from: number, to: number, part: number) => from + (to - from) * part;

/** By how fast someone goes, in metres a second: creeping, walking and running. */
const SPEEDS = { creep: 0.3, walk: 1.6, run: 6.5 };
/** How far the body gets over a foot that carries it, before `Stand.size`, and the share of a stride that it does. */
const SWEEP = { creep: 0.2, walk: 0.42, run: 0.62 };
const CARRIES = { creep: 0.7, walk: 0.62, run: 0.36 };
/** How high an ankle comes in a step, and how much higher for every metre that it goes. */
const HIGH = { low: 0.07, perMetre: 0.26, most: 0.26 };
/** How far a foot is turned out, in radians. */
const TURNED_OUT = 0.1;
/** How high an ankle is over a foot that is about to leave, and when it begins to rise, as a share of its time on the ground. */
const ROLL = { high: 0.06, from: 0.5 };
/** When toes fold on their way, and when they open again, as shares of it, and how high a step is for them to close. */
const FOLDS = { from: 0.02, all: 0.32, opens: 0.66, open: 0.94, low: 0.07, high: 0.15 };
/** How far toes are closed while someone is in the air, and how soon a foot that lands is flat, per second. */
const LOOSE_FOLD = 0.7;
const DOWN = 40;

/** What toes do. */
export interface FootPose {
    /** How far the ankle has come up while the toes are still on the ground, in metres. */
    roll: number;
    /** How far the toes are closed, from 0 to 1. */
    fold: number;
}

/** What a foot is like. */
export interface FootShape {
    /** How high an ankle has to be, over where it is when the foot stands, for no toe to reach into the ground. */
    clear: (pose: Readonly<FootPose>) => number;
    /** How far ahead an ankle gets by rolling up that far over toes that stay in place. */
    advance: (roll: number) => number;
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
    /** Where the middle between the hips is ahead of the middle of the body. */
    ahead: number;
    /** How far from under its hip a foot may be for a leg to reach it, before `Stand.size`. */
    reach: number;
}

const getPart = (speed: number, { creep, walk, run }: typeof SWEEP) =>
    speed < SPEEDS.walk
        ? mix(creep, walk, ramp(speed, SPEEDS.creep, SPEEDS.walk))
        : mix(walk, run, ramp(speed, SPEEDS.walk, SPEEDS.run));

/** How much ground both feet together cover in one stride, in the world. */
export const getStride = (speed: number, size: number): number =>
    (getPart(speed, SWEEP) * size) / getPart(speed, CARRIES);

/** Whether someone this fast walks, rather than only shifting. */
const isWalking = (speed: number): boolean => speed > SPEEDS.creep;

const getHeight = (far: number) => Math.min(HIGH.most, HIGH.low + far * HIGH.perMetre);

/** `spots` are where the feet are at rest, the left one first, and `width` how far from the middle they are in a run. */
export function createWalkingFeet(
    spots: readonly { x: number; z: number }[],
    width: number,
    { clear, advance, limits }: FootShape,
) {
    const footing = createFooting(spots, limits);
    const feet: WalkingFoot[] = spots.map(({ x, z }) => ({
        ...{ x, z, lift: 0, yaw: 0, roll: 0, fold: 0 },
    }));
    /** How far each had rolled up as it left, and how high it is over the ground besides that. */
    const states = spots.map(() => ({ rolled: 0, above: 0 }));
    const targets = spots.map(({ x, z }): Required<FootTarget> => ({
        x,
        z,
        yaw: 0,
        isLoose: false,
        within: undefined,
    }));
    const hips = spots.map(() => ({ x: 0, z: 0 }));
    const until: (number | undefined)[] = spots.map(() => undefined);
    const going = { x: 0, z: 0 };
    /** Whether another foot is on its way, so that this one has to carry them, flat on the ground. */
    const isLeftAlone = (index: number) => {
        for (let other = 0; other < feet.length; other++)
            if (other !== index && (footing.feet[other]?.done ?? 1) < 1) return true;
        return false;
    };

    return {
        feet: feet as readonly Readonly<WalkingFoot>[],
        update({
            stand,
            step,
            velocity,
            phase,
            heading,
            coming,
            places,
            ahead,
            reach,
        }: Walk): void {
            const { turn, size } = stand;
            const speed = Math.hypot(velocity.x, velocity.y);
            const strides = isWalking(speed);
            const carries = getPart(speed, CARRIES);
            Object.assign(going, { x: velocity.x, z: velocity.y });
            /** Which way they go, as seen from the body, and how far a foot is ahead of its hip as it lands. */
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            const half = strides ? getPart(speed, SWEEP) / 2 / speed : 0;
            const [alongX, alongZ] = [
                (velocity.x * cos - velocity.y * sin) * half,
                (velocity.x * sin + velocity.y * cos) * half,
            ];
            const shares = spots.map((_, index) => (((phase + index / 2) % 1) + 1) % 1);
            for (const [index, target] of targets.entries()) {
                const [place, hip, own = 0] = [places[index], hips[index], shares[index]];
                if (!place || !hip) continue;
                const side = index === 0 ? -1 : 1;
                hip.x = ahead + Math.sin(heading) * side * width;
                hip.z = Math.cos(heading) * side * width;
                target.isLoose = place.isLoose ?? false;
                target.within = strides ? undefined : place.within;
                target.yaw = heading - side * TURNED_OUT;
                const isItsTurn = strides && own >= carries;
                until[index] = isItsTurn ? ((1 - own) * getStride(speed, size)) / speed : undefined;
                // Ahead of its hip as it lands, and as far behind as it leaves.
                const part = isItsTurn ? 1 : 1 - (2 * own) / carries;
                const isStriding = strides && !target.isLoose;
                target.x = isStriding ? hip.x + alongX * part : place.x;
                target.z = isStriding ? hip.z + alongZ * part : place.z;
            }
            footing.update(stand, step, targets, {
                ...{ coming, heading },
                strides: strides ? { velocity: going, until, reach, hips, getHeight } : undefined,
            });

            for (const [index, foot] of feet.entries()) {
                const [at, state, target] = [footing.feet[index], states[index], targets[index]];
                if (!at || !state || !target) continue;
                const { done, high } = at;
                foot.yaw = at.yaw;
                if (target.isLoose) {
                    const part = 1 - Math.exp(-step * DOWN * 0.5);
                    foot.roll *= 1 - part;
                    foot.fold += (LOOSE_FOLD - foot.fold) * part;
                    state.above = at.lift;
                } else if (done >= 1) {
                    // Flat for the first half of its time, and then the ankle comes up over toes that stay.
                    const share =
                        strides && until[index] === undefined ? (shares[index] ?? 0) / carries : 0;
                    const resting = strides || isLeftAlone(index) ? 0 : (places[index]?.roll ?? 0);
                    const wanted =
                        resting + ROLL.high * ramp(share, ROLL.from, 1) * ramp(speed, 0, 1.2);
                    foot.roll += (wanted - foot.roll) * (1 - Math.exp(-step * DOWN));
                    foot.fold *= Math.exp(-step * DOWN);
                    // After a jump there may be some way left to the ground.
                    state.above *= Math.exp(-step * DOWN);
                    state.rolled = foot.roll;
                } else {
                    const resting = strides || isLeftAlone(index) ? 0 : (places[index]?.roll ?? 0);
                    foot.roll =
                        state.rolled * (1 - ramp(done, 0, 0.35)) + resting * ramp(done, 0.6, 1);
                    foot.fold =
                        ramp(done, FOLDS.from, FOLDS.all) *
                        (1 - ramp(done, FOLDS.opens, FOLDS.open)) *
                        ramp(high, FOLDS.low, FOLDS.high);
                    // Up quickly, and down onto the ground softly.
                    state.above = Math.max(
                        state.above * Math.exp(-step * DOWN),
                        high * Math.sin(Math.PI * done ** 0.85),
                    );
                }
                foot.lift = Math.max(state.above + foot.roll, clear(foot));
                const over = advance(foot.roll);
                foot.x = at.x + Math.cos(foot.yaw) * over;
                foot.z = at.z - Math.sin(foot.yaw) * over;
            }
        },
    };
}
