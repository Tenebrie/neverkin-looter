import { ramp } from './loftShapes.ts';
import type * as THREE from 'three/webgpu';

// What legs of every number have in common: bending so that they end where a foot is, and feet that stay
// where they were put until the body has moved on too far.

/** A leg of two parts: the lower one hangs in the upper one. */
export interface Leg {
    thigh: THREE.Object3D;
    shin: THREE.Object3D;
    /** How long either part is. */
    upper: number;
    lower: number;
}

/** How a leg is bent, in radians, as `THREE.Object3D.rotation` takes it. */
export interface LegBend {
    /** Of the thigh: out to the side, and ahead. */
    aside: number;
    ahead: number;
    /** How far the knee is bent. */
    knee: number;
}

/** How much of a leg's length it is in no hurry to stretch, as a knee snaps when it is nearly straight. */
const SOFT = 0.03;

/** How far a leg stretches to get as far as `length`. It never becomes quite straight. */
function soften(length: number, whole: number): number {
    const firm = whole * (1 - SOFT);
    if (length <= firm) return length;
    return firm + whole * SOFT * (1 - Math.exp((firm - length) / (whole * SOFT)));
}

/** Bends a leg so that it ends at `x`, `y` and `z`, as seen from where it hangs, with the knee ahead. */
export function reachWithLeg(
    { upper, lower }: Pick<Leg, 'upper' | 'lower'>,
    x: number,
    y: number,
    z: number,
    out: LegBend,
): LegBend {
    // The knee bends in the plane that the leg is tilted into.
    const down = Math.hypot(y, z);
    const least = Math.abs(upper - lower) + 0.05;
    const length = soften(Math.max(least, Math.hypot(x, down)), upper + lower);
    const atHip = (upper * upper + length * length - lower * lower) / (2 * upper * length);
    const atKnee = (upper * upper + lower * lower - length * length) / (2 * upper * lower);
    out.aside = Math.atan2(-z, -y);
    out.ahead = Math.atan2(x, down) + Math.acos(Math.min(1, Math.max(-1, atHip)));
    out.knee = Math.PI - Math.acos(Math.min(1, Math.max(-1, atKnee)));
    return out;
}

/** Moves a bend some of the way to another one. */
export function mixBends(from: LegBend, to: Readonly<LegBend>, part: number): void {
    from.aside += (to.aside - from.aside) * part;
    from.ahead += (to.ahead - from.ahead) * part;
    from.knee += (to.knee - from.knee) * part;
}

/**
 * Bends a leg the other way, with its knee behind it, and leaves the foot where it is. Only for legs whose parts are
 * equally long.
 */
export function turnKnee(bend: LegBend): void {
    bend.ahead -= bend.knee;
    bend.knee = -bend.knee;
}

export function bendLeg({ thigh, shin }: Leg, { aside, ahead, knee }: Readonly<LegBend>): void {
    thigh.rotation.set(aside, 0, ahead);
    shin.rotation.z = -knee;
}

/**
 * How long a step takes that puts a foot back under someone, in seconds, one that a move asks for, and one that is
 * overdue. How high it goes, and how much higher per metre, up to the most.
 */
const STEP = { seconds: 0.2, quick: 0.13, late: 0.11, height: 0.045, perMetre: 0.12, most: 0.1 };
/** How far a step has come when the next foot may lift, so that someone always stands on one. */
const NEARLY_DOWN = 0.85;
/** A foot follows once it is this far from where it belongs, in metres before `size`. */
const TOO_FAR = 0.13;
/** After a turn, each of them goes on stepping until it is this close, so that nobody stands on twisted legs. */
const CLOSE = 0.07;
/** How far ahead of a turn feet are put down, in radians, so that they needn't step again when it is over. */
const AHEAD = 0.6;
/** Further than this in one frame, in metres, and the body was put somewhere else. */
const TELEPORT = 1.2;
/** How soon a foot in the air gets to where it belongs, per second. */
const LOOSE = 22;
/** A foot that is this far on its way to a limit takes a step: to being twisted or in the way, and out of reach. */
const NEARLY = 0.6;
const NEARLY_OUT = 0.93;
/** Steps get quicker by this much for every radian per second that the body turns, up to the most. */
const HURRY = { perTurn: 0.22, most: 2.4 };
/** Higher than this, a foot isn't on the ground, in metres before `size`. */
const IN_THE_AIR = 0.02;

const NOWHERE_ELSE = { x: 0, z: 0 };
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Where a leg lets its foot be while that stands on the ground, against the hips. A step begins well before, so in
 * ordinary movement nobody gets there. Whoever is turned faster than they can step turns on the foot that carries them.
 */
export interface FootLimits {
    /** How far it may be turned from where it points at rest, in radians, around its ball, so far ahead of the ankle. */
    turn: number;
    ball: number;
    /** How far it may be from where it belongs, in metres before `size`. */
    away: number;
    /** How much further out it has to stay than the foot next to it, in metres before `size`. */
    apart: number;
}
/** Those of someone who stands on two feet as people do. */
const USUAL_LIMITS: FootLimits = { turn: 0.9, ball: 0.1, away: 0.55, apart: 0.05 };

/** Where a foot is, on the ground as seen from the body: x ahead and z to the right. */
export interface Foot {
    x: number;
    z: number;
    /** How high it is off the ground. */
    lift: number;
}

/** A foot that stands by itself, and how it is turned against the body, as `rotation.y`. */
export interface PlantedFoot extends Foot {
    yaw: number;
    /** How far it has come on its way through the air, from 0 to 1, or 1 if it stands, and how high it gets. */
    done: number;
    high: number;
    /** For how long it has stood since it landed, in seconds. */
    stood: number;
}

/** Where the body is, and how it is turned, as `rotation.y`. */
export interface Stand {
    x: number;
    z: number;
    turn: number;
    size: number;
}

/** Where a foot should be, as seen from the body. */
export interface FootTarget {
    x: number;
    z: number;
    /** Whether it is in the air anyway, and goes there without a step, as in a jump. */
    isLoose?: boolean;
    /** How it is turned there against the body, as `rotation.y`. */
    yaw?: number;
    /** How close to it is close enough, in metres before `size`, for someone who is particular about where it stands. */
    within?: number | undefined;
}

/** What feet do that walk by a gait, rather than only when they have to. */
export interface FootStrides {
    /** How fast the body goes, in the world. */
    velocity: { x: number; z: number };
    /** For each foot how long it still is on its way, in seconds, or nothing if it is its turn to stand. */
    until: readonly (number | undefined)[];
    /** For each foot how long it is until it lands the next time, in seconds, and where that is, as seen from the body. */
    lands: readonly number[];
    goals: readonly { x: number; z: number }[];
    /** How long a foot is on its way, and how long it stands, in seconds. */
    swings: number;
    stands: number;
    /** How far from under its hip a leg reaches, before `size`, and where those are, as seen from the body. */
    reach: number;
    hips: readonly { x: number; z: number }[];
    /** How high a foot gets in a step of so many metres before `size`. */
    getHeight: (far: number) => number;
}

/** How much of the speed of the ground a foot in a stride has as it leaves and lands, so that it swings out a little. */
const FOLLOWS = 0.45;
/** The least that a foot in a stride takes, in seconds, and the most that one still does whose owner has stopped. */
const LEAST = 0.1;
const LANDS = 0.14;
/** The most that any foot in a stride is on its way, in seconds, also of someone who slows down meanwhile. */
const LONGEST = 0.32;
/** How much of its turn has to be left for a foot to take a step, or it would hardly leave the ground. */
const ENOUGH = 0.45;
/** A foot that has come down stands for this share of the usual time at least, and for so long after a stop, in seconds. */
const RESTS = { share: 0.5, stopped: 0.08 };
/** How far a foot in a stride has come, from 0 to 1, when it begins to come back from its way around the other one. */
const AROUND_UNTIL = 0.5;
/** How much further out than the other foot one stays on its way at least, in metres before `size`. */
const BESIDE = 0.05;
/** With this much `need`, a foot is about as twisted as legs go, and leaves whatever the other one does. */
const TWISTED = 1.35;
/** How far a foot in a stride has come when it points where it lands. */
const TURNED = 0.6;
/** How long a step takes at most that begins before its turn, as a share of the usual time. */
const SLOWEST = 1.1;

/** What else is known about a frame, besides where the body and its feet should be. */
export interface FootingOptions {
    /** How far the body is about to turn from `Stand.turn`, against `rotation.y`, so that all feet follow. */
    coming?: number;
    /** How far it is about to get in the time that a step takes, in the world, for steps while it moves on. */
    going?: { x: number; z: number };
    /** How the hips are turned against the body, if that is what feet go by. */
    heading?: number;
    strides?: FootStrides | undefined;
}

/**
 * Feet that stand still in the world while the body above them turns or shifts, or a move wants them
 * elsewhere, and take a step when they are too far from there, one after the other. A foot on the
 * ground stays as it is, unless its leg can't be like that: then it comes along just as far as that takes, see
 * `FootLimits`. `spots` are where they
 * belong at rest, as seen from the body. Of four feet, two may step at once if they are across from each other, as in a
 * trot, but never two side by side, which would be a hop. With `strides`, a gait says when each has its turn.
 */
export function createFooting(
    spots: readonly { x: number; z: number }[],
    limits: FootLimits = USUAL_LIMITS,
) {
    const feet: PlantedFoot[] = spots.map(({ x, z }) => ({
        ...{ x, z, lift: 0, yaw: 0, done: 1, high: 0, stood: Infinity },
    }));
    /** In the world. `step` is how far a foot has come on its way to its target, or 1 if it stands. */
    const placed = spots.map(() => ({
        ...{ x: 0, z: 0, yaw: 0, fromX: 0, fromZ: 0, fromYaw: 0, step: 1, high: 0, away: 0 },
        /** How much it needs to step, from 1 on. */
        need: 0,
        /** How far it is on its way out of reach, from 1 on, whichever way it points. */
        stretched: 0,
        /** Which of all steps its last one was. */
        steppedAt: -Infinity,
        /** How far from where it may be it was last. */
        wasFar: Infinity,
        /** Of a step in a stride: where it goes, from the body, and how long it takes and still does. */
        ...{ isStride: false, goalX: 0, goalZ: 0, lasts: 0, left: 0 },
        /** How long it has stood, in seconds. */
        stood: Infinity,
        /** Whether it has come down before its turn was over, and stands until the next one. */
        isEarly: false,
    }));
    let isPlaced = false;
    let steps = 0;
    /** Which foot in a stride has just left before its turn. */
    let early: number | undefined;
    /** And which one has just come down although it is still its turn. */
    let landed: number | undefined;
    /** Whether the feet still have to come along with a turn. */
    let isComing = false;
    /** How fast the body turns, in radians per second, and where it was. */
    let turning = 0;
    const last = { x: 0, z: 0, turn: 0 };
    /** How fast the ground goes by for feet in a stride. It comes to rest softly for those whose owner stops at once. */
    const passing = { x: 0, z: 0 };
    /** Which foot is next to each: the one on the other side that is as far ahead. */
    const beside = spots.map(({ x, z }) =>
        spots.findIndex((other) => other.z * z < 0 && Math.abs(other.x - x) < 0.2),
    );

    /** Whether a move wants a foot somewhere else than at rest. */
    const isAsked = (index: number, { x, z, within }: FootTarget) => {
        // Whoever is particular about it is in no hurry.
        if (within !== undefined) return false;
        const spot = spots[index] ?? NOWHERE_ELSE;
        return Math.hypot(x - spot.x, z - spot.z) > 0.05;
    };
    /**
     * Whether a foot may step while others do: only the one across from it may be in the air as well. In a hurry,
     * such as for a move, it doesn't wait for another to be all the way down.
     */
    const mayLift = (index: number, isInHurry: boolean) =>
        placed.every(({ step }, other) => {
            const [own, its] = [spots[index], spots[other]];
            const isDown = step >= 1 && (feet[other]?.lift ?? 0) < IN_THE_AIR;
            if ((isInHurry ? step >= NEARLY_DOWN : isDown) || !own || !its) return true;
            const isAcross = own.x * its.x < 0 && own.z * its.z < 0;
            return spots.length > 2 && isAcross;
        });

    /**
     * The one that has to step the most, if any does. In a turn, they take turns, and nobody else goes first while it
     * waits for others to land.
     */
    const findNext = (targets: readonly FootTarget[], isGoing: boolean) => {
        let next: { foot: (typeof placed)[number]; canLift: boolean; isTurn: boolean } | undefined;
        for (const [index, foot] of placed.entries()) {
            const target = targets[index];
            if (!target || foot.step < 1 || target.isLoose || foot.need <= 1) continue;
            if (foot.isStride && foot.stood < RESTS.stopped) continue;
            const isQuick = !isComing || isGoing || isAsked(index, target);
            const canLift = mayLift(index, isQuick);
            if (isQuick && !canLift) continue;
            const isTurn = isQuick || foot.steppedAt < steps - spots.length / 2;
            const isBefore = isTurn === next?.isTurn ? foot.need > next.foot.need : isTurn || !next;
            if (isBefore) next = { foot, canLift, isTurn };
        }
        return next?.canLift ? next.foot : undefined;
    };

    return {
        feet: feet as readonly Readonly<PlantedFoot>[],
        /** Which foot left in this frame although it wasn't its turn, as the body went elsewhere. The gait goes on from there. */
        getEarly: () => early,
        /** Which foot has landed in this frame before its turn was over. The gait goes on from there as well. */
        getLanded: () => landed,
        /**
         * Has a foot where it is now, as seen from the body, such as at the end of a run. In the air, it is on its
         * way to where it belongs.
         */
        put(index: number, { x, z, lift }: Foot, { turn, size, ...body }: Stand): void {
            const [foot, shown] = [placed[index], feet[index]];
            if (!foot || !shown) return;
            Object.assign(shown, { x, z, lift, yaw: 0 });
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            foot.x = body.x + (x * cos + z * sin) * size;
            foot.z = body.z + (z * cos - x * sin) * size;
            foot.yaw = turn;
            foot.step = lift > IN_THE_AIR ? 0 : 1;
            foot.wasFar = Infinity;
            [foot.fromX, foot.fromZ, foot.fromYaw] = [foot.x, foot.z, turn];
            [foot.high, foot.isStride] = [STEP.height, false];
            Object.assign(last, { x: body.x, z: body.z, turn });
            isPlaced = true;
        },
        /** Moves on by a frame. `targets` are where a move wants the feet, in the order of `spots`. */
        update(
            { x, z, turn, size }: Stand,
            step: number,
            targets: readonly FootTarget[] = spots,
            { coming = 0, going = NOWHERE_ELSE, heading = 0, strides }: FootingOptions = {},
        ): void {
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            const landing = strides ? turn : turn - Math.min(AHEAD, Math.max(-AHEAD, coming));
            const [landCos, landSin] = [Math.cos(landing), Math.sin(landing)];
            // What is in the air goes along with the body, and what steps goes to where the body will be.
            const toWorldX = (at: FootTarget) =>
                x +
                (at.isLoose
                    ? (at.x * cos + at.z * sin) * size
                    : (at.x * landCos + at.z * landSin) * size + going.x);
            const toWorldZ = (at: FootTarget) =>
                z +
                (at.isLoose
                    ? (at.z * cos - at.x * sin) * size
                    : (at.z * landCos - at.x * landSin) * size + going.z);
            const isElsewhere = Math.hypot(x - last.x, z - last.z) > TELEPORT;
            const turned = Math.abs(wrap(turn - last.turn));
            if (step > 0 && isPlaced)
                turning += (turned / step - turning) * (1 - Math.exp(-step * 30));
            Object.assign(last, { x, z, turn });
            for (const [index, foot] of placed.entries()) {
                const target = targets[index];
                if (!target) continue;
                foot.away = Math.hypot(toWorldX(target) - foot.x, toWorldZ(target) - foot.z) / size;
                if (!target.isLoose && (!isPlaced || isElsewhere))
                    Object.assign(foot, {
                        ...{ x: toWorldX(target), z: toWorldZ(target), step: 1, away: 0 },
                        yaw: landing + (target.yaw ?? 0),
                    });
            }
            isComing ||= coming !== 0;
            const hipCos = Math.cos(turn + heading);
            const hipSin = Math.sin(turn + heading);
            /** What a foot may only be so far from, in the world: its hip in a stride, or else where it belongs. */
            const getMiddle = (
                index: number,
                foot: { x: number; z: number },
                target: FootTarget,
            ) => {
                const hip = strides?.hips[index];
                const spot = spots[index] ?? target;
                // Or anywhere between there and where a move wants it.
                const [alongX, alongZ] = [target.x - spot.x, target.z - spot.z];
                const [dx, dz] = [(foot.x - x) / size, (foot.z - z) / size];
                const part =
                    ((dx * cos - dz * sin - spot.x) * alongX +
                        (dx * sin + dz * cos - spot.z) * alongZ) /
                    Math.max(1e-6, alongX * alongX + alongZ * alongZ);
                const between = Math.min(1, Math.max(0, part));
                const ahead = hip ? hip.x : spot.x + alongX * between;
                const aside = hip ? hip.z : spot.z + alongZ * between;
                return [
                    x + (ahead * cos + aside * sin) * size,
                    z + (aside * cos - ahead * sin) * size,
                    (strides?.reach ?? limits.away) * size,
                ] as const;
            };
            /** How much further out a foot is than the one next to it, and has to be, in the world. */
            const getRoom = (index: number, foot: { x: number; z: number }) => {
                const next = beside[index] ?? -1;
                const other = placed[next];
                const rest = strides?.hips ?? targets;
                const [own, its] = [rest[index], rest[next]];
                if (!other || !own || !its || targets[next]?.isLoose)
                    return { apart: Infinity, least: 0 };
                const side = Math.sign(spots[index]?.z ?? 0);
                const apart = ((foot.z - other.z) * hipCos + (foot.x - other.x) * hipSin) * side;
                // Some moves want them closer than that.
                const wanted =
                    (own.z - its.z) * Math.cos(heading) + (own.x - its.x) * Math.sin(heading);
                return { apart, least: Math.min(limits.apart, wanted * side * NEARLY) * size };
            };
            const keepApart = (index: number, foot: { x: number; z: number }) => {
                const { apart, least } = getRoom(index, foot);
                const out = Math.max(0, least - apart) * Math.sign(spots[index]?.z ?? 0);
                foot.x += hipSin * out;
                foot.z += hipCos * out;
            };
            /** The same on its way, which it is done with as it lands, or it would jump to there. */
            const goAround = (index: number, foot: (typeof placed)[number]) => {
                const { apart, least } = getRoom(index, foot);
                const out =
                    Math.max(0, least - apart) *
                    (1 - ramp(foot.step, AROUND_UNTIL, 1)) *
                    Math.sign(spots[index]?.z ?? 0);
                foot.x += hipSin * out;
                foot.z += hipCos * out;
            };
            /** Has a foot where its leg can be, from wherever it is. */
            const holdFoot = (index: number, target: FootTarget) => {
                const [foot, other] = [placed[index], placed[beside[index] ?? -1]];
                if (!foot) return;
                const wanted = turn + (target.yaw ?? 0);
                const twisted = wrap(foot.yaw - wanted);
                // In the air it is free to turn.
                const most = limits.turn * (strides && foot.step < 1 ? 1 - foot.step : 1);
                if (Math.abs(twisted) > most) {
                    const held = wanted + Math.sign(twisted) * most;
                    const ball = limits.ball * size;
                    foot.x += (Math.cos(foot.yaw) - Math.cos(held)) * ball;
                    foot.z -= (Math.sin(foot.yaw) - Math.sin(held)) * ball;
                    foot.yaw = held;
                }
                const [toX, toZ, reach] = getMiddle(index, foot, target);
                const far = Math.hypot(foot.x - toX, foot.z - toZ);
                // At the end of a run it may be further away, and stays there until it steps.
                const held = Math.min(far, Math.max(reach, foot.wasFar));
                foot.wasFar = held;
                if (far > held) {
                    foot.x = toX + ((foot.x - toX) * held) / far;
                    foot.z = toZ + ((foot.z - toZ) * held) / far;
                }
                // The one in the air goes around the one that stands.
                if (foot.step >= 1 && other && other.step < 1) return;
                if (strides && foot.step < 1) goAround(index, foot);
                else keepApart(index, foot);
            };
            const tooFar = isComing ? CLOSE : TOO_FAR;
            for (const [index, foot] of placed.entries()) {
                const target = targets[index];
                if (!target || target.isLoose || foot.step < 1) continue;
                const [toX, toZ, most] = getMiddle(index, foot, target);
                // Where it could step now, which may be blocked by the one next to it, whose turn it is then.
                const goal = { x: toWorldX(target), z: toWorldZ(target) };
                if (!strides) keepApart(index, goal);
                foot.away = Math.hypot(goal.x - foot.x, goal.z - foot.z) / size;
                const { apart, least } = getRoom(index, foot);
                // One that a gait would have elsewhere by now is fine, as long as its leg gets there.
                foot.stretched = Math.max(
                    strides ? 0 : foot.away / (target.within ?? tooFar),
                    Math.hypot(foot.x - toX, foot.z - toZ) / (most * NEARLY_OUT),
                );
                foot.need = Math.max(
                    foot.stretched,
                    Math.abs(wrap(foot.yaw - turn - (target.yaw ?? 0))) / (limits.turn * NEARLY),
                    // In a stride, the other foot goes around it anyway, and whoever is where they belong is fine.
                    !strides && foot.away > CLOSE ? 1 + ramp(least / NEARLY - apart, 0, least) : 0,
                );
            }

            const hurry = Math.min(HURRY.most, 1 + turning * HURRY.perTurn);
            early = landed = undefined;
            if (strides)
                for (const [index, foot] of placed.entries()) {
                    const [target, goal] = [targets[index], strides.goals[index]];
                    const until = strides.until[index];
                    if (until === undefined) foot.isEarly = false;
                    if (!target || !goal || target.isLoose || foot.step < 1) continue;
                    const lands = strides.lands[index] ?? 0;
                    // One step in every turn, if there is enough left of it. Whoever is out of reach takes one besides.
                    const isItsTurn =
                        until !== undefined && !foot.isEarly && until > strides.swings * ENOUGH;
                    const isOut = foot.stretched > 1;
                    const isTwisted = foot.need > TWISTED;
                    if (!isOut && foot.stood < strides.stands * RESTS.share) continue;
                    if (
                        !isItsTurn &&
                        !isOut &&
                        (foot.need <= 1 || !(isTwisted || mayLift(index, true)))
                    )
                        continue;
                    // Before its turn, it still lands when that would, which keeps the feet apart. Where that takes too long, as
                    // in a slow walk, the gait goes on from here instead.
                    const isInTime = lands <= LONGEST && until === undefined;
                    if (!isItsTurn && !isInTime && isOut && until === undefined) early = index;
                    const usual = strides.swings * (isInTime ? SLOWEST : 1);
                    const lasts = Math.min(
                        LONGEST,
                        isItsTurn ? lands : Math.min(usual, isInTime ? lands : Infinity),
                    );
                    Object.assign(foot, {
                        ...{ fromX: foot.x - x, fromZ: foot.z - z, fromYaw: foot.yaw, step: 0 },
                        ...{ goalX: toWorldX(goal) - x, goalZ: toWorldZ(goal) - z },
                        ...{ isStride: true, lasts, left: lasts, high: 0 },
                    });
                }
            const isGoing = Math.hypot(going.x, going.z) > 0.05;
            const next = strides ? undefined : findNext(targets, isGoing);
            if (!next && coming === 0 && placed.every(({ step: at }) => at >= 1)) isComing = false;
            if (next) {
                next.steppedAt = steps++;
                Object.assign(next, { fromX: next.x, fromZ: next.z, fromYaw: next.yaw, step: 0 });
                next.high = Math.min(STEP.most, STEP.height + next.away * STEP.perMetre);
                next.isStride = false;
            }
            const settling = Math.exp(-step * LOOSE);
            passing.x = strides?.velocity.x ?? passing.x * settling;
            passing.z = strides?.velocity.z ?? passing.z * settling;
            for (const [index, foot] of placed.entries()) {
                const [shown, target] = [feet[index], targets[index]];
                if (!shown || !target) continue;
                const yaw = target.yaw ?? 0;
                if (target.isLoose) {
                    shown.x = target.x + (shown.x - target.x) * settling;
                    shown.z = target.z + (shown.z - target.z) * settling;
                    shown.yaw = yaw + wrap(shown.yaw - yaw) * settling;
                    shown.lift *= settling;
                    const at = { x: shown.x, z: shown.z, isLoose: true };
                    [foot.x, foot.z, foot.step] = [toWorldX(at), toWorldZ(at), 1];
                    foot.yaw = turn + shown.yaw;
                    [shown.done, shown.high] = [1, foot.high];
                    continue;
                }
                const wasOnItsWay = foot.step < 1;
                foot.stood = wasOnItsWay ? 0 : foot.stood + step;
                if (foot.step < 1 && foot.isStride) {
                    // It lands when it said it would, or sooner, whatever becomes of the gait meanwhile: someone may turn back,
                    // slow down or stop, and it would hang in the air until it is its turn again.
                    const until = strides?.until[index] ?? foot.left;
                    foot.left = Math.min(foot.left, until, strides ? Infinity : LANDS);
                    const part = step >= foot.left ? 1 : step / foot.left;
                    // Someone who speeds up is ahead of their feet for a moment, rather than having them jump.
                    foot.step += Math.min((1 - foot.step) * part, step / LEAST);
                    foot.left -= step;
                    if (foot.step > 0.999) {
                        foot.step = 1;
                        foot.isEarly = strides?.until[index] !== undefined;
                        if (foot.isEarly) landed = index;
                    }
                    const goal = strides?.goals[index] ?? target;
                    const lands = { x: toWorldX(goal), z: toWorldZ(goal) };
                    // Not across the one that stands, which hips that have turned would have it do.
                    if (strides && (placed[beside[index] ?? -1]?.step ?? 0) >= 1) {
                        const past = -getRoom(index, lands).apart + BESIDE * size;
                        const out = Math.max(0, past) * Math.sign(spots[index]?.z ?? 0);
                        lands.x += hipSin * out;
                        lands.z += hipCos * out;
                    }
                    foot.goalX += (lands.x - x - foot.goalX) * (1 - settling);
                    foot.goalZ += (lands.z - z - foot.goalZ) * (1 - settling);
                    const { step: done, fromX, fromZ, goalX, goalZ } = foot;
                    const eased = done * done * (3 - 2 * done);
                    // Along with the body, but it leaves and lands at nearly the speed of the ground.
                    // No further than in a step that begins now, as someone may have been slower when it did.
                    const lasts = Math.min(foot.lasts, strides?.swings ?? Infinity);
                    const swung = done * (2 * done - 1) * (done - 1) * lasts * FOLLOWS;
                    foot.x = x + fromX + (goalX - fromX) * eased - passing.x * swung;
                    foot.z = z + fromZ + (goalZ - fromZ) * eased - passing.z * swung;
                    const turned = ramp(done, 0, TURNED);
                    foot.yaw = foot.fromYaw + wrap(landing + yaw - foot.fromYaw) * turned;
                    const far = Math.hypot(goalX - fromX, goalZ - fromZ) / size;
                    foot.high = Math.max(foot.high, strides?.getHeight(far) ?? 0);
                } else if (foot.step < 1) {
                    const seconds = isGoing || isAsked(index, target) ? STEP.quick : STEP.seconds;
                    foot.step = Math.min(1, foot.step + (step * hurry) / seconds);
                    const part = foot.step * foot.step * (3 - 2 * foot.step);
                    foot.x = foot.fromX + (toWorldX(target) - foot.fromX) * part;
                    foot.z = foot.fromZ + (toWorldZ(target) - foot.fromZ) * part;
                    foot.yaw = foot.fromYaw + wrap(landing + yaw - foot.fromYaw) * part;
                }
                holdFoot(index, target);
            }
            // Once all of them are somewhere, as one that has just landed may be where another one is on its way.
            for (const [index, foot] of placed.entries()) {
                const [shown, target] = [feet[index], targets[index]];
                if (!shown || !target || target.isLoose) continue;
                if (strides && foot.step < 1) {
                    const past = -getRoom(index, foot).apart + BESIDE * size;
                    const out = Math.max(0, past) * Math.sign(spots[index]?.z ?? 0);
                    foot.x += hipSin * out;
                    foot.z += hipCos * out;
                }
                const [dx, dz] = [(foot.x - x) / size, (foot.z - z) / size];
                shown.x = dx * cos - dz * sin;
                shown.z = dx * sin + dz * cos;
                shown.yaw = wrap(foot.yaw - turn);
                [shown.done, shown.high, shown.stood] = [foot.step, foot.high, foot.stood];
                shown.lift =
                    foot.step < 1
                        ? Math.max(shown.lift * settling, Math.sin(foot.step * Math.PI) * foot.high)
                        : shown.lift * settling;
                if (shown.lift < 1e-4) shown.lift = 0;
            }
            isPlaced = true;
        },
    };
}
