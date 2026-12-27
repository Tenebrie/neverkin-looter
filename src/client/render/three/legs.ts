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
 * How long a step takes that puts a foot back under someone, in seconds, and one that a move asks for. How
 * high it goes, and how much higher per metre, up to the most.
 */
const STEP = { seconds: 0.2, quick: 0.13, height: 0.045, perMetre: 0.12, most: 0.1 };
/** How far a step has come when the next foot may lift, so that someone always stands on one. */
const NEARLY_DOWN = 0.85;
/** A foot follows once it is this far from where it belongs, in metres before `size`. */
const TOO_FAR = 0.13;
/** After a turn, each of them goes on stepping until it is this close, so that nobody stands on twisted legs. */
const CLOSE = 0.07;
/** How far ahead of a turn feet are put down, in radians, so that they needn't step again when it is over. */
const AHEAD = 0.6;
/** Further than this, and they were put somewhere else. */
const TELEPORT = 1.2;
/** How soon a foot in the air gets to where it belongs, per second. */
const LOOSE = 22;

/** Higher than this, a foot isn't on the ground, in metres before `size`. */
const IN_THE_AIR = 0.02;

const NOWHERE_ELSE = { x: 0, z: 0 };

/** Where a foot is, on the ground as seen from the body: x ahead and z to the right. */
export interface Foot {
    x: number;
    z: number;
    /** How high it is off the ground. */
    lift: number;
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
}

/**
 * Feet that stand still in the world while the body above them turns or shifts, or a move wants them
 * elsewhere, and take a step when they are too far from there, one after the other. A foot on the ground never
 * slides. `spots` are where they belong at rest, as seen from the body. Of four feet, two may step at once if they
 * are across from each other, as in a trot, but never two side by side, which would be a hop.
 */
export function createFooting(spots: readonly { x: number; z: number }[]) {
    const feet: Foot[] = spots.map(({ x, z }) => ({ x, z, lift: 0 }));
    /** In the world. `step` is how far a foot has come on its way to its target, or 1 if it stands. */
    const placed = spots.map(() => ({ x: 0, z: 0, fromX: 0, fromZ: 0, step: 1, high: 0, away: 0 }));
    let isPlaced = false;
    /** Whether the feet still have to come along with a turn. */
    let isComing = false;

    /** Whether a foot may step while others do: only the one across from it may be in the air as well. */
    const mayLift = (index: number) =>
        placed.every(({ step }, other) => {
            const [own, its] = [spots[index], spots[other]];
            if (step >= NEARLY_DOWN || !own || !its) return true;
            const isAcross = own.x * its.x < 0 && own.z * its.z < 0;
            return spots.length > 2 && isAcross;
        });

    /** The one that is furthest from where it belongs, if any is too far. */
    const findNext = (targets: readonly FootTarget[], tooFar: number) => {
        let next: (typeof placed)[number] | undefined;
        for (const [index, foot] of placed.entries()) {
            if (foot.step < 1 || targets[index]?.isLoose || !mayLift(index)) continue;
            if (foot.away > (next?.away ?? tooFar)) next = foot;
        }
        return next;
    };

    return {
        feet: feet as readonly Readonly<Foot>[],
        /**
         * Has a foot where it is now, as seen from the body, such as at the end of a run. In the air, it is on its
         * way to where it belongs.
         */
        put(index: number, { x, z, lift }: Foot, { turn, size, ...body }: Stand): void {
            const [foot, shown] = [placed[index], feet[index]];
            if (!foot || !shown) return;
            Object.assign(shown, { x, z, lift });
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            foot.x = body.x + (x * cos + z * sin) * size;
            foot.z = body.z + (z * cos - x * sin) * size;
            foot.step = lift > IN_THE_AIR ? 0 : 1;
            [foot.fromX, foot.fromZ, foot.high] = [foot.x, foot.z, STEP.height];
            isPlaced = true;
        },
        /** Moves on by a frame. `targets` are where a move wants the feet, in the order of `spots`. */
        update(
            { x, z, turn, size }: Stand,
            step: number,
            targets: readonly FootTarget[] = spots,
            /** How far the body is about to turn from `turn`, against `rotation.y`, so that all of them follow. */
            coming = 0,
            /** How far it is about to get in the time that a step takes, in the world, for steps while it moves on. */
            going: { x: number; z: number } = NOWHERE_ELSE,
        ): void {
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            const landing = turn - Math.min(AHEAD, Math.max(-AHEAD, coming));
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
            for (const [index, foot] of placed.entries()) {
                const target = targets[index];
                if (!target) continue;
                foot.away = Math.hypot(toWorldX(target) - foot.x, toWorldZ(target) - foot.z) / size;
                if (!target.isLoose && (!isPlaced || foot.away > TELEPORT))
                    [foot.x, foot.z, foot.step, foot.away] = [
                        toWorldX(target),
                        toWorldZ(target),
                        1,
                        0,
                    ];
            }
            isComing ||= coming !== 0;
            const next = findNext(targets, isComing ? CLOSE : TOO_FAR);
            if (!next && coming === 0 && placed.every(({ step }) => step >= 1)) isComing = false;
            if (next) {
                [next.fromX, next.fromZ, next.step] = [next.x, next.z, 0];
                next.high = Math.min(STEP.most, STEP.height + next.away * STEP.perMetre);
            }
            const settling = Math.exp(-step * LOOSE);
            for (const [index, spot] of spots.entries()) {
                const [foot, shown, target] = [placed[index], feet[index], targets[index]];
                if (!foot || !shown || !target) continue;
                if (target.isLoose) {
                    shown.x = target.x + (shown.x - target.x) * settling;
                    shown.z = target.z + (shown.z - target.z) * settling;
                    shown.lift *= settling;
                    const at = { x: shown.x, z: shown.z, isLoose: true };
                    [foot.x, foot.z, foot.step] = [toWorldX(at), toWorldZ(at), 1];
                    continue;
                }
                if (foot.step < 1) {
                    const isAsked =
                        Math.hypot(target.x - spot.x, target.z - spot.z) > 0.05 ||
                        Math.hypot(going.x, going.z) > 0.05;
                    const seconds = isAsked ? STEP.quick : STEP.seconds;
                    foot.step = Math.min(1, foot.step + step / seconds);
                    const part = foot.step * foot.step * (3 - 2 * foot.step);
                    foot.x = foot.fromX + (toWorldX(target) - foot.fromX) * part;
                    foot.z = foot.fromZ + (toWorldZ(target) - foot.fromZ) * part;
                }
                const [dx, dz] = [(foot.x - x) / size, (foot.z - z) / size];
                shown.x = dx * cos - dz * sin;
                shown.z = dx * sin + dz * cos;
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
