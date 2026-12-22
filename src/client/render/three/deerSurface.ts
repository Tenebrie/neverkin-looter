import * as THREE from 'three/webgpu';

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

/** As wide as the deer at its widest, thighs and shoulder blades included. */
const HALF_WIDTH = 0.255;
/** Where its rump and its breast end. */
const ENDS = { back: -1, front: 0.27 };
/** How finely cloth is laid, in metres. */
const STEP = 0.01;

/** How high its back is at a spot, or undefined beside it. */
function getHeight(x: number, z: number, gap: number): number | undefined {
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

/**
 * Where cloth ends up that starts at a spot on the deer and goes `length` metres outwards: over its
 * back, and then straight down. `gap` is how far it stays away from the fur.
 */
function layCloth(
    start: { x: number; z: number },
    out: { x: number; z: number },
    length: number,
    gap: number,
): THREE.Vector3 {
    let { x, z } = start;
    let y = getHeight(x, z, gap) ?? 1.3;
    let left = length;
    let isHanging = false;
    while (left > 0) {
        const [nextX, nextZ] = [x + out.x * STEP, z + out.z * STEP];
        const height = isHanging ? undefined : getHeight(nextX, nextZ, gap);
        // Too steep to lie on.
        if (height === undefined || height < y - STEP * 4) {
            isHanging = true;
            y -= Math.min(STEP, left);
            left -= STEP;
            continue;
        }
        left -= Math.hypot(STEP, height - y);
        [x, y, z] = [nextX, height, nextZ];
    }
    return new THREE.Vector3(x, y, z);
}

/** For what lies on the deer's back, as `ClothSpec.place`: it starts along the spine. */
export function placeOnBack(around: number, down: number): THREE.Vector3 {
    const out = { x: Math.cos(around), z: Math.sin(around) };
    return layCloth({ x: -0.42 + out.x * 0.35, z: out.z * 0.02 }, out, down, 0.05);
}

/** The same for the tails of a coat, which start around the waist. */
export function placeAroundWaist(around: number, down: number): THREE.Vector3 {
    const out = { x: Math.cos(around), z: Math.sin(around) };
    return layCloth({ x: DEER_WAIST.x + out.x * 0.17, z: out.z * 0.18 }, out, down, 0.03);
}
