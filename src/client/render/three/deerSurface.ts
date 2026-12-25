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
/** Where its rump and its breast end. */
const ENDS = { back: -1, front: 0.27 };
/** How finely cloth is laid, in metres. */
const STEP = 0.01;

/** How high the back of the deer is at a spot, or undefined beside it. */
function getBackHeight(x: number, z: number, gap: number): number | undefined {
    const part = z / (HALF_WIDTH + gap);
    if (Math.abs(part) >= 1 || x < ENDS.back - gap || x > ENDS.front + gap) return undefined;
    const index = DEER_RINGS.findIndex(([at]) => at > x);
    const after = DEER_RINGS[index < 0 ? DEER_RINGS.length - 1 : index] ?? DEER_RINGS[0];
    const before = DEER_RINGS[Math.max(0, (index < 0 ? DEER_RINGS.length : index) - 1)] ?? after;
    const span = after[0] - before[0];
    const mix = span > 0 ? Math.min(1, Math.max(0, (x - before[0]) / span)) : 0;
    const high = before[1] + (after[1] - before[1]) * mix + gap;
    const middle = 1.1;
    // Rounder than a circle, because her shoulder blades and haunches fill the corners.
    return middle + (high - middle) * Math.cbrt(1 - Math.abs(part) ** 3);
}

/** How high her waist is at a spot, up to where clothes on her chest cover it, or undefined beside it. */
function getWaistHeight(x: number, z: number, gap: number): number | undefined {
    /** How far out the spot is on a ring, where 1 is on its edge. */
    const measure = ([, middle, front, back, side]: (typeof WAIST_RINGS)[number]) => {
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

/**
 * Where cloth ends up that starts at a spot on the deer and goes `length` metres outwards: over its
 * back, and straight down wherever that is steep. `gap` is how far it stays away from the fur.
 */
function layCloth(
    start: { x: number; z: number },
    out: { x: number; z: number },
    length: number,
    gap: number,
): ClothPlace {
    let { x, z } = start;
    let y = getHeight(x, z, gap) ?? 1.3;
    let left = length;
    /** Which way is out where it hangs: straight away from the side or the end that it hangs over. */
    let wall: THREE.Vector3 | undefined;
    while (left > 0) {
        const [nextX, nextZ] = [x + out.x * STEP, z + out.z * STEP];
        const height = getHeight(nextX, nextZ, gap);
        // Too steep to lie on, so it hangs, down to where it may lie again.
        if (height === undefined || height < y - STEP * 4) {
            const isOverEnd = nextX < ENDS.back - gap || nextX > ENDS.front + gap;
            wall = isOverEnd
                ? new THREE.Vector3(Math.sign(out.x), 0, 0)
                : new THREE.Vector3(0, 0, Math.sign(out.z));
            y -= Math.min(STEP, left);
            left -= STEP;
            continue;
        }
        wall = undefined;
        left -= Math.hypot(STEP, height - y);
        [x, y, z] = [nextX, height, nextZ];
    }
    return {
        at: new THREE.Vector3(x, y, z),
        out: wall ?? new THREE.Vector3(out.x, 0, out.z),
        isLying: !wall,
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
 * For what lies on the deer's back, as `ClothSpec.place`. It starts around the waist, and from there along
 * the spine, where both sides meet. `around` goes evenly along that, from 0 in front to half a turn at
 * the tail.
 */
export function placeOnBack(around: number, down: number): ClothPlace {
    const turn = Math.atan2(Math.sin(around), Math.cos(around));
    const side = Math.sign(turn) || 1;
    const along = (Math.abs(turn) / Math.PI) * (SLIT + HALF_NECK);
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
    return layCloth({ x: start.x, z: start.z * side }, out, down, DRAPE_GAP);
}

/** Where a drape is on the spine at `x`, for what is sewn onto it, as seen from `DEER_BACK`. */
export const getDrapeHeight = (x: number): number =>
    (getHeight(x + DEER_BACK.x, 0, DRAPE_GAP) ?? DEER_BACK.y) - DEER_BACK.y;

/** As `placeOnBack`, for the tails of a coat, which start around the waist. */
export function placeAroundWaist(around: number, down: number): ClothPlace {
    const out = { x: Math.cos(around), z: Math.sin(around) };
    return layCloth({ x: DEER_WAIST.x + out.x * 0.17, z: out.z * 0.18 }, out, down, 0.03);
}

/** How much a spot goes along with her waist rather than with the deer, from 0 to 1. */
export const getWaistHold = ({ x, y, z }: THREE.Vector3): number =>
    ramp(Math.hypot(x - DEER_WAIST.x, z), 0.26, 0.17) * ramp(y, 1.26, 1.36);
