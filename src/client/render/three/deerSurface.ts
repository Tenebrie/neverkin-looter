import * as THREE from 'three/webgpu';
import type { ClothPlace } from './cloth.ts';
import { ramp } from './loftShapes.ts';

/**
 * The deer from its rump to its shoulders: along x, with the top, the bottom and the width of each
 * ring around it.
 */
export const DEER_RINGS = [
    [-0.97, 1.26, 1, 0.13],
    [-0.87, 1.345, 0.87, 0.215],
    [-0.74, 1.36, 0.84, 0.25],
    [-0.6, 1.345, 0.87, 0.22],
    [-0.48, 1.325, 0.89, 0.195],
    [-0.32, 1.315, 0.81, 0.235],
    [-0.16, 1.32, 0.765, 0.26],
    [-0.02, 1.34, 0.745, 0.245],
    [0.1, 1.35, 0.745, 0.215],
    [0.2, 1.28, 0.79, 0.17],
] as const;

/** Where the back of the deer is, for what it carries. */
export const DEER_BACK = new THREE.Vector3(-0.34, 1.29, 0);
/** Where someone's waist joins the deer. */
export const DEER_WAIST = new THREE.Vector3(0.04, 1.08, 0);

/** The waist that grows out of it, from `DEER_WAIST` up, as rings for `createUpright`. */
export const WAIST_RINGS = [
    [0.12, 0.01, 0.2, 0.18, 0.21],
    [0.24, 0.005, 0.16, 0.14, 0.18],
    [0.31, 0, 0.125, 0.115, 0.15],
    [0.36, 0, 0.12, 0.11, 0.145],
] as const;

/** As wide as the deer at its widest, thighs and shoulder blades included. */
const HALF_WIDTH = 0.255;
/** Where its rump and its breast end, and where it starts to get narrower and lower towards the breast. */
const ENDS = { back: -1, front: 0.27, shoulders: 0.1 };
/** How high the point of its breast is. */
const BREAST = 1.085;
/** How finely cloth is laid, in metres. */
const STEP = 0.01;

/** How far out a spot is, seen from above, where 1 is on the edge, and which way is out there. */
function measureOutline(x: number, z: number, gap: number): { part: number; out: THREE.Vector3 } {
    const long = ENDS.front - ENDS.shoulders + gap;
    const ahead = Math.max(0, x - ENDS.shoulders) / long;
    const aside = Math.abs(z) / (HALF_WIDTH + gap);
    if (x < ENDS.back - gap) return { part: 1, out: new THREE.Vector3(-1, 0, 0) };
    // Between an ellipse and a box: its shoulders are round, and its legs come out right under them.
    return {
        part: Math.hypot(ahead ** 2, aside ** 2) ** 0.5,
        out: new THREE.Vector3(
            ahead ** 3 / long,
            0,
            (Math.sign(z) * aside ** 3) / (HALF_WIDTH + gap),
        ).normalize(),
    };
}

/** How high the back of the deer is at a spot, or undefined beside it. */
function getBackHeight(x: number, z: number, gap: number): number | undefined {
    if (measureOutline(x, z, gap).part >= 1) return undefined;
    const last = DEER_RINGS[DEER_RINGS.length - 1] ?? DEER_RINGS[0];
    // The breast slopes, so cloth stays away from it ahead as well as above.
    const slope = [
        ...DEER_RINGS.slice(0, -1),
        [last[0] + gap / 2, last[1]],
        [ENDS.front + gap, BREAST],
    ] as const;
    const index = slope.findIndex(([at]) => at > x);
    const after = slope[index < 0 ? slope.length - 1 : index] ?? DEER_RINGS[0];
    const before = slope[Math.max(0, (index < 0 ? slope.length : index) - 1)] ?? after;
    const span = after[0] - before[0];
    const mix = span > 0 ? Math.min(1, Math.max(0, (x - before[0]) / span)) : 0;
    const high = before[1] + (after[1] - before[1]) * mix + gap;
    const middle = 1.1;
    // Rounder than a circle, because her shoulder blades and haunches fill the corners.
    const aside = Math.min(1, Math.abs(z) / (HALF_WIDTH + gap));
    return middle + (high - middle) * Math.cbrt(1 - aside ** 3);
}

/** How high her waist is at a spot, up to where clothes on her chest cover it, or undefined beside it. */
function getWaistHeight(x: number, z: number, room: number): number | undefined {
    /** How far out the spot is on a ring, where 1 is on its edge. */
    const measure = ([y, middle, front, back, side]: (typeof WAIST_RINGS)[number]) => {
        // It leaves the skin gradually, or else it would stand out from the waist as a shelf.
        const gap = room * (1 - 0.8 * ramp(y, 0.24, 0.36));
        const ahead = x - DEER_WAIST.x - middle;
        return Math.hypot(ahead / ((ahead > 0 ? front : back) + gap), z / (side + gap));
    };
    let above: { y: number; out: number } | undefined;
    for (const ring of WAIST_RINGS.toReversed()) {
        const here = { y: DEER_WAIST.y + ring[0], out: measure(ring) };
        if (here.out <= 1) {
            if (!above) return here.y;
            const part = (above.out - 1) / (above.out - here.out);
            return above.y + (here.y - above.y) * part;
        }
        above = here;
    }
    return undefined;
}

/** How high whatever is on top at a spot is, or undefined beside her. */
function getHeight(x: number, z: number, gap: number): number | undefined {
    const [back, waist] = [getBackHeight(x, z, gap), getWaistHeight(x, z, gap)];
    return back === undefined || waist === undefined ? (back ?? waist) : Math.max(back, waist);
}

/** How cloth goes on where it hangs: how far out it goes for each metre down, and how soon it does. */
const FALL = { flare: 0.14, soon: 0.12, lowest: 0.2 };

/** A line of cloth from where it is sewn on down to the ground. */
export interface ClothPath {
    /** Where it is, `down` metres along it. */
    at: (down: number) => ClothPlace;
    /** How long it is down to a height. */
    measureTo: (y: number) => number;
}

/**
 * Cloth that starts at a spot on the deer and goes outwards. It lies taut over whatever is highest and
 * spans the hollows between, so its slope only ever gets steeper, and then it hangs. `gap` is how far it
 * stays away from the fur.
 */
function layCloth(
    start: { x: number; z: number },
    out: { x: number; z: number },
    gap: number,
): ClothPath {
    /** Along the line, seen from above, and how high. */
    type Point = readonly [along: number, y: number];
    const hull: Point[] = [];
    const getSlope = ([from, high]: Point, [to, low]: Point) => (high - low) / (to - from);
    let edge = 0;
    for (; ; edge += STEP) {
        const y = getHeight(start.x + out.x * edge, start.z + out.z * edge, gap);
        if (y === undefined) break;
        const point: Point = [edge, y];
        for (;;) {
            const [before, last] = [hull.at(-2), hull.at(-1)];
            if (!before || !last || getSlope(before, last) < getSlope(last, point)) break;
            hull.pop();
        }
        hull.push(point);
    }
    const last: Point = hull.at(-1) ?? [0, 1.3];
    const before: Point = hull.at(-2) ?? [last[0] - 1, last[1]];
    const wall = measureOutline(start.x + out.x * edge, start.z + out.z * edge, gap).out;
    // From lying to hanging without a corner.
    const lean = Math.min(1, 1 / Math.max(0.001, getSlope(before, last)));
    let [along, y] = last;
    const points: Point[] = [...hull];
    while (y > FALL.lowest) {
        const eased = Math.exp((y - last[1]) / FALL.soon);
        along += (FALL.flare + (lean - FALL.flare) * eased) * STEP;
        y -= STEP;
        points.push([along, y]);
    }
    let length = 0;
    const path = points.map(([along, y], index) => {
        const [wasAlong, wasY] = points[index - 1] ?? [along, y];
        length += Math.hypot(along - wasAlong, y - wasY);
        return { along, y, down: length };
    });
    const mixAt = (index: number, part: number, down: number): ClothPlace => {
        const to = path[Math.max(0, index)] ?? { along: 0, y: 1.3 };
        const from = path[index - 1] ?? to;
        const along = from.along + (to.along - from.along) * part;
        const isLying = down < (path[hull.length - 1]?.down ?? 0);
        return {
            at: new THREE.Vector3(
                start.x + out.x * along,
                from.y + (to.y - from.y) * part,
                start.z + out.z * along,
            ),
            out: isLying ? new THREE.Vector3(out.x, 0, out.z) : wall.clone(),
            isLying,
        };
    };
    return {
        at(down) {
            const found = path.findIndex((one) => one.down >= down);
            const index = found < 0 ? path.length - 1 : found;
            const [from, to] = [path[index - 1]?.down ?? 0, path[index]?.down ?? 0];
            return mixAt(index, to > from ? Math.min(1, (down - from) / (to - from)) : 1, down);
        },
        measureTo: (y) => (path.find((one) => one.y <= y) ?? path.at(-1))?.down ?? 0,
    };
}

/** How far a drape stays away from the fur. */
const DRAPE_GAP = 0.05;
/** The neck of a drape: how far from the middle of the waist it lies around it, and where the slit behind it ends. */
const NECK = { front: 0.124, back: 0.114, side: 0.149, end: -0.77 };
/** Along the slit, which is sewn shut, and then around half of the waist, in metres. */
const SLIT = DEER_WAIST.x - NECK.back - NECK.end;
const HALF_NECK = 0.43;
/**
 * How much of a drape's columns go to the neck, more than its length has, as the folds in front fan out. With
 * a number of columns that four divides, one of them is where the neck ends, or else the slit would gape there.
 */
const NECK_SHARE = 0.5;

/**
 * For what lies on the deer's back, as `ClothSpec.place`. It starts around the waist, and from there along
 * the spine, where both sides meet. `around` goes along that, from 0 in front to half a turn at the tail.
 */
export function layOnBack(around: number): ClothPath {
    const turn = Math.atan2(Math.sin(around), Math.cos(around));
    const side = Math.sign(turn) || 1;
    const share = Math.abs(turn) / Math.PI;
    const along =
        share < NECK_SHARE
            ? (share / NECK_SHARE) * HALF_NECK
            : HALF_NECK + ((share - NECK_SHARE) / (1 - NECK_SHARE)) * SLIT;
    const start = { x: 0, z: 0 };
    /** Which way it goes from there: to the sides from the spine, and ahead and back at both ends. */
    let angle: number;
    if (along < HALF_NECK) {
        const at = (along / HALF_NECK) * Math.PI;
        const ahead = Math.cos(at);
        start.x = DEER_WAIST.x + ahead * (ahead > 0 ? NECK.front : NECK.back);
        start.z = Math.sin(at) * NECK.side;
        angle = 1.65 * Math.sin(at / 2);
    } else {
        const part = (along - HALF_NECK) / SLIT;
        start.x = DEER_WAIST.x - NECK.back - part * SLIT;
        angle = 1.65 + (Math.PI - 1.65) * part ** 2.2;
    }
    const out = { x: Math.cos(angle), z: Math.sin(angle) * side };
    return layCloth({ x: start.x, z: start.z * side }, out, DRAPE_GAP);
}

/** Where a drape is on the spine at `x`, for what is sewn onto it, as seen from `DEER_BACK`. */
export const getDrapeHeight = (x: number): number =>
    (getHeight(x + DEER_BACK.x, 0, DRAPE_GAP) ?? DEER_BACK.y) - DEER_BACK.y;

/** As `layOnBack`, for the tails of a coat, which start around the waist. */
export function placeAroundWaist(around: number, down: number): ClothPlace {
    const out = { x: Math.cos(around), z: Math.sin(around) };
    return layCloth({ x: DEER_WAIST.x + out.x * 0.17, z: out.z * 0.18 }, out, 0.03).at(down);
}

/** How much a spot goes along with her waist rather than with the deer, from 0 to 1. */
export const getWaistHold = ({ x, y, z }: THREE.Vector3): number =>
    ramp(Math.hypot(x - DEER_WAIST.x, z), 0.26, 0.17) * ramp(y, 1.26, 1.36);
