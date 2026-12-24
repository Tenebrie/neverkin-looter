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

export function bendLeg({ thigh, shin }: Leg, { aside, ahead, knee }: Readonly<LegBend>): void {
    thigh.rotation.set(aside, 0, ahead);
    shin.rotation.z = -knee;
}

/** How long a step takes that puts a foot back under someone, in seconds, and how high it goes. */
const STEP = { seconds: 0.2, height: 0.055 };
/** How far a step has come when the next foot may lift, so that someone always stands on one. */
const NEARLY_DOWN = 0.85;
/** A foot follows once it is this far from where it belongs, in metres before `size`. */
const TOO_FAR = 0.13;
/** Further than this, and they were put somewhere else. */
const TELEPORT = 1.2;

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

/**
 * Feet that stand still in the world while the body above them turns or shifts, and take a step after it
 * when it gets too far, one after the other. `spots` are where they belong, as seen from the body.
 */
export function createFooting(spots: readonly { x: number; z: number }[]) {
    const feet: Foot[] = spots.map(({ x, z }) => ({ x, z, lift: 0 }));
    /** In the world. `step` is how far a foot has come on its way to its spot, or 1 if it stands. */
    const placed = spots.map(() => ({ x: 0, z: 0, fromX: 0, fromZ: 0, step: 1 }));
    let isPlaced = false;

    return {
        feet: feet as readonly Readonly<Foot>[],
        /** Puts a foot down where it is now, as seen from the body, such as at the end of a run. */
        put(index: number, x: number, z: number, { turn, size, ...body }: Stand): void {
            const foot = placed[index];
            if (!foot) return;
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            foot.x = body.x + (x * cos + z * sin) * size;
            foot.z = body.z + (z * cos - x * sin) * size;
            foot.step = 1;
            isPlaced = true;
        },
        update({ x, z, turn, size }: Stand, step: number): void {
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            /** How many others are on their way, as someone has to stay on the ground. */
            const stepping = placed.reduce(
                (sum, foot) => sum + (foot.step < NEARLY_DOWN ? 1 : 0),
                0,
            );
            let isFree = stepping < Math.max(1, spots.length / 2);
            for (const [index, spot] of spots.entries()) {
                const [foot, shown] = [placed[index], feet[index]];
                if (!foot || !shown) continue;
                const spotX = x + (spot.x * cos + spot.z * sin) * size;
                const spotZ = z + (spot.z * cos - spot.x * sin) * size;
                const away = Math.hypot(spotX - foot.x, spotZ - foot.z) / size;
                if (!isPlaced || away > TELEPORT) {
                    [foot.x, foot.z, foot.step] = [spotX, spotZ, 1];
                } else if (foot.step >= 1 && away > TOO_FAR && isFree) {
                    [foot.fromX, foot.fromZ, foot.step] = [foot.x, foot.z, 0];
                    isFree = false;
                }
                if (foot.step < 1) {
                    foot.step = Math.min(1, foot.step + step / STEP.seconds);
                    const part = foot.step * foot.step * (3 - 2 * foot.step);
                    foot.x = foot.fromX + (spotX - foot.fromX) * part;
                    foot.z = foot.fromZ + (spotZ - foot.fromZ) * part;
                }
                const [dx, dz] = [(foot.x - x) / size, (foot.z - z) / size];
                shown.x = dx * cos - dz * sin;
                shown.z = dx * sin + dz * cos;
                shown.lift = foot.step < 1 ? Math.sin(foot.step * Math.PI) * STEP.height : 0;
            }
            isPlaced = true;
        },
    };
}

/** How high a foot goes for how fast a move takes it somewhere, at most, and how soon. */
const LIFT = { perSpeed: 0.018, most: 0.07, quick: 40 };

/** Lifts feet that a move puts somewhere else, `count` of them, rather than having them slide there. */
export function createLifts(count: number) {
    const feet = Array.from({ length: count }, () => ({ at: 0, lift: 0 }));
    /** `at` is how far the move has put that foot. Returns how high it is meanwhile. */
    return (index: number, at: number, step: number): number => {
        const foot = feet[index];
        if (!foot || step <= 0) return 0;
        const wanted = Math.min(LIFT.most, (Math.abs(at - foot.at) / step) * LIFT.perSpeed);
        foot.at = at;
        // Frames are never quite even, and feet shouldn't show it.
        foot.lift += (wanted - foot.lift) * (1 - Math.exp(-step * LIFT.quick));
        return foot.lift;
    };
}
