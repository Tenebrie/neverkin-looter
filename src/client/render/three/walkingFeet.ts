import type { Stand } from './legs.ts';
import { ramp } from './loftShapes.ts';

// Feet that stand flat on the ground wherever they are put down, and leave it only to take a step: one after the other
// in a walk or a run, and whenever the body has turned or shifted too far above them.

const mix = (from: number, to: number, part: number) => from + (to - from) * part;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** By how fast someone goes, in metres a second: creeping, walking and running. */
const SPEEDS = { creep: 0.3, walk: 1.6, run: 6.5 };
/** How far the body gets over a foot that carries it, before `Stand.size`, and the share of a stride that it does. */
const SWEEP = { creep: 0.22, walk: 0.5, run: 0.72 };
const CARRIES = { creep: 0.7, walk: 0.6, run: 0.33 };
/** How high an ankle comes in a step, and how much higher for every metre that it goes. */
const HIGH = { low: 0.05, perMetre: 0.12, most: 0.3 };
/** How long a step takes that isn't part of a stride, in seconds, one that a move asks for, one that is overdue, and at least. */
const SECONDS = { usual: 0.2, quick: 0.13, late: 0.12, least: 0.1 };
/** A foot follows once it is this far from where it belongs: at rest, while the body turns, and in a stride. */
const TOO_FAR = { still: 0.13, turning: 0.07, striding: 0.34 };
/** How much a foot that is turned the wrong way counts as being away, in metres for a radian. */
const ASKEW = 0.16;
/** How far ahead of a turn feet are put down, in radians. */
const AHEAD = 0.6;
/** Further than this, and the body was put somewhere else. */
const TELEPORT = 1.6;
/** How much of the speed of the ground a foot has as it leaves and lands, so that it swings out a little at both ends. */
const FOLLOWS = 0.45;
/** How soon a foot in the air gets to where it belongs, per second. */
const LOOSE = 22;
const DOWN = 40;
/** How far toes hang down from a foot on its way, in radians, and how far a foot is turned out. */
const DROOP = 0.85;
const TURNED_OUT = 0.1;

/** What a foot looks like from the side: how high its ankle is over the sole, and how far it reaches from there. */
export interface FootShape {
    ankle: number;
    toes: number;
    heel: number;
}

/** Where a foot is, as seen from the body: x ahead, z to the right, and turned as `rotation.y`. */
export interface WalkingFoot {
    x: number;
    z: number;
    /** How high its ankle is over where it is when the foot stands. */
    lift: number;
    yaw: number;
    /** How far its toes hang down, in radians. */
    droop: number;
    /** Whether it stands on the ground, flat and still. */
    isDown: boolean;
}

/** Where a foot belongs while the body stands. */
export interface FootPlace {
    x: number;
    z: number;
    /** Whether it is in the air anyway, as in a jump. */
    isLoose: boolean;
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
    places: readonly FootPlace[];
    /** Where the middle between the hips is ahead of the middle of the body. */
    ahead: number;
}

const getPart = (speed: number, { creep, walk, run }: typeof SWEEP) =>
    speed < SPEEDS.walk
        ? mix(creep, walk, ramp(speed, SPEEDS.creep, SPEEDS.walk))
        : mix(walk, run, ramp(speed, SPEEDS.walk, SPEEDS.run));

/** How much ground both feet together cover in one stride, in the world. */
export const getStride = (speed: number, size: number): number =>
    (getPart(speed, SWEEP) * size) / getPart(speed, CARRIES);

/** Whether someone this fast walks, rather than only shifting. */
export const isWalking = (speed: number): boolean => speed > SPEEDS.creep;

/** `spots` are where the feet are at rest, the left one first, and `width` how far from the middle they are in a run. */
export function createWalkingFeet(
    spots: readonly { x: number; z: number }[],
    width: number,
    { ankle, toes, heel }: FootShape,
) {
    const feet: WalkingFoot[] = spots.map(({ x, z }) => ({
        ...{ x, z, lift: 0, yaw: 0, droop: 0, isDown: true },
    }));
    const states = spots.map(() => ({
        /** In the world. */
        ...{ x: 0, z: 0, yaw: 0 },
        /** Where it left the ground, from the body as that was then, and how it was turned. */
        ...{ fromX: 0, fromZ: 0, fromYaw: 0 },
        /** Where it is on its way to, from the body, which changes softly if someone stops or turns meanwhile. */
        ...{ goalX: 0, goalZ: 0 },
        /** How far it has come on its way, or 1 if it stands, and how long that takes, and still does, in seconds. */
        ...{ done: 1, lasts: 0, left: 0 },
        ...{ high: 0, isStride: false },
    }));
    let isPlaced = false;
    let isTurning = false;
    /** How high an ankle has to be so that toes that hang down don't reach into the ground. */
    const clear = (droop: number) =>
        Math.max(
            0,
            ankle * (Math.cos(droop) - 1) + toes * Math.sin(droop),
            ankle * (Math.cos(droop) - 1) - heel * Math.sin(droop),
        );

    return {
        feet: feet as readonly Readonly<WalkingFoot>[],
        update({ stand, step, velocity, phase, heading, coming, places, ahead }: Walk): void {
            const { x, z, turn, size } = stand;
            const speed = Math.hypot(velocity.x, velocity.y);
            const strides = isWalking(speed);
            const length = getStride(speed, size);
            const carries = getPart(speed, CARRIES);
            const sweep = getPart(speed, SWEEP) * size;
            const landing = turn - Math.min(AHEAD, Math.max(-AHEAD, coming));
            isTurning = coming !== 0 || (isTurning && states.some(({ done }) => done < 1));

            for (const [index, state] of states.entries()) {
                const [foot, place] = [feet[index], places[index]];
                if (!foot || !place) continue;
                const side = index === 0 ? -1 : 1;
                const own = (((phase + index / 2) % 1) + 1) % 1;
                const isTurnToGo = strides && own >= carries;
                /** Until the foot has to be down, in seconds. */
                const until = isTurnToGo ? ((1 - own) * length) / speed : 0;

                // Where it belongs now, in the world: under the hips on its way back, or where it rests.
                const facing = strides ? turn + heading : landing;
                const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
                const [restX, restZ] = strides ? [0, side * width] : [place.x, place.z];
                const [middleX, middleZ] = strides
                    ? [x + Math.cos(turn) * ahead * size, z - Math.sin(turn) * ahead * size]
                    : [x, z];
                let toX = middleX + (restX * cos + restZ * sin) * size;
                let toZ = middleZ + (restZ * cos - restX * sin) * size;
                const toYaw = facing - side * TURNED_OUT;
                const along = strides && !isTurnToGo ? 0.5 - own / carries : 0.5;
                if (strides) {
                    const far = (sweep * along) / speed;
                    toX += velocity.x * far;
                    toZ += velocity.y * far;
                }

                const away = Math.hypot(toX - state.x, toZ - state.z) / size;
                if (!isPlaced || away > TELEPORT)
                    Object.assign(state, { x: toX, z: toZ, yaw: toYaw, done: 1 });
                if (place.isLoose) {
                    const part = 1 - Math.exp(-step * LOOSE);
                    foot.x += (place.x - foot.x) * part;
                    foot.z += (place.z - foot.z) * part;
                    foot.yaw += (heading - side * TURNED_OUT - foot.yaw) * part;
                    foot.lift *= 1 - part;
                    foot.droop *= 1 - part;
                    foot.isDown = false;
                    const [c, s] = [Math.cos(turn), Math.sin(turn)];
                    state.x = x + (foot.x * c + foot.z * s) * size;
                    state.z = z + (foot.z * c - foot.x * s) * size;
                    Object.assign(state, { yaw: turn + foot.yaw, done: 1 });
                    continue;
                }
                if (state.done >= 1) {
                    const other = states[1 - index];
                    const askew = Math.abs(wrap(toYaw - state.yaw)) * ASKEW;
                    const limit = strides
                        ? TOO_FAR.striding
                        : isTurning
                          ? TOO_FAR.turning
                          : TOO_FAR.still;
                    const isLate = away + askew > limit && !isTurnToGo;
                    const isFree = !other || other.done >= 1;
                    if (isTurnToGo ? until > step : isLate && isFree) {
                        const isAsked = spots[index]?.x !== place.x;
                        const usual = isAsked ? SECONDS.quick : SECONDS.usual;
                        const lasts = isTurnToGo ? until : strides ? SECONDS.late : usual;
                        Object.assign(state, {
                            ...{ fromX: state.x - x, fromZ: state.z - z, fromYaw: state.yaw },
                            ...{ goalX: toX - x, goalZ: toZ - z },
                            ...{ done: 0, lasts, left: lasts, high: 0, isStride: isTurnToGo },
                        });
                    }
                }
                if (state.done < 1) {
                    if (state.isStride && isTurnToGo) state.left = until;
                    const part = step >= state.left ? 1 : step / state.left;
                    // Someone who speeds up is ahead of their feet for a moment, rather than having them jump.
                    state.done += Math.min((1 - state.done) * part, step / SECONDS.least);
                    state.left -= step;
                    if (state.done > 0.999) state.done = 1;
                    const soften = 1 - Math.exp(-step * LOOSE);
                    state.goalX += (toX - x - state.goalX) * soften;
                    state.goalZ += (toZ - z - state.goalZ) * soften;
                    const { done, fromX, fromZ, goalX, goalZ } = state;
                    const eased = done * done * (3 - 2 * done);
                    // Along with the body, but it leaves and lands at nearly the speed of the ground.
                    const swung = done * (2 * done - 1) * (done - 1) * state.lasts * FOLLOWS;
                    state.x = x + mix(fromX, goalX, eased) - velocity.x * swung;
                    state.z = z + mix(fromZ, goalZ, eased) - velocity.y * swung;
                    state.yaw = state.fromYaw + wrap(toYaw - state.fromYaw) * eased;
                    const far = Math.hypot(goalX - fromX, goalZ - fromZ) / size;
                    state.high = Math.max(
                        state.high,
                        Math.min(HIGH.most, HIGH.low + far * HIGH.perMetre),
                    );
                }

                const [dx, dz] = [(state.x - x) / size, (state.z - z) / size];
                foot.x = dx * Math.cos(turn) - dz * Math.sin(turn);
                foot.z = dx * Math.sin(turn) + dz * Math.cos(turn);
                foot.yaw = wrap(state.yaw - turn);
                foot.isDown = state.done >= 1;
                // It peels off the ground toes last, and is flat again just before it lands.
                const inStep = foot.isDown ? 0 : Math.sin(Math.min(1, state.done * 1.12) * Math.PI);
                foot.droop = DROOP * inStep * ramp(state.high, 0, HIGH.most * 0.7);
                // After a jump there may be some way left to the ground.
                foot.lift = foot.isDown
                    ? foot.lift * Math.exp(-step * DOWN)
                    : Math.max(state.high * Math.sin(state.done * Math.PI), clear(foot.droop));
            }
            isPlaced = true;
        },
    };
}
