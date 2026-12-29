import * as THREE from 'three/webgpu';
import type { FeatherLook } from '../birdFeathers.ts';
import { createFeather, scatter } from '../birdFeathers.ts';
import { createUpright, paintShape, ramp } from '../loftShapes.ts';
import { color, createBlock, darken } from './garmentShapes.ts';

// A mantle of large feathers over the shoulders, in rows like tiles, larger on the left. What of it lies on the arms
// moves along with them, so that an arm that is raised lifts its feathers instead of coming through them.

const paint = new THREE.Color();

/** What the tips of the feathers have of the sky, so that each of them shows from above. */
const SHEEN = color(0x86a9cc);

/** Which part of the mantle is open in front, in radians from straight ahead to either side. */
const OPEN = 0.62;
/** From the neck, 0, to the edge, 1: where a row of feathers has its roots and its tips, and how many are in it. */
const ROWS = [
    { root: 0.44, tip: 1.16, count: 18, wide: 0.062 },
    { root: 0.22, tip: 0.86, count: 14, wide: 0.06 },
    { root: 0.03, tip: 0.56, count: 11, wide: 0.055 },
] as const;

/** From 0 on the right to 1 on the left. */
const getLeft = (around: number) => Math.max(0, -Math.sin(around));

/** A spot on the mantle, this far around from straight ahead, and this far from the neck to its edge. */
function placeOnMantle(around: number, part: number): THREE.Vector3 {
    const [ahead, aside] = [Math.cos(around), Math.sin(around)];
    const left = getLeft(around);
    const beside = aside ** 2;
    const reach = {
        x: ahead > 0 ? 0.235 : 0.31,
        z: 0.43 + 0.1 * left,
    };
    const neck = { x: 0.075, z: 0.085 };
    // Level over the shoulders, and steep from there. In front and behind, it goes straight down.
    const falls = part ** (1.25 + 1.35 * beside);
    const behind = Math.max(0, -ahead);
    const drop = 0.22 + 0.05 * left + 0.14 * behind ** 2 + 0.2 * left * behind;
    const out = part ** 0.85;
    return new THREE.Vector3(
        ahead * (neck.x + (reach.x - neck.x) * out),
        0.6 - drop * falls,
        aside * (neck.z + (reach.z - neck.z) * out),
    );
}

/** The colours of one of many feathers: nearly black at its root, and light where its edge catches the light. */
function lookLikeRaven(one: THREE.Color, seed: number): FeatherLook {
    const shift = 0.85 + 0.35 * scatter(seed);
    return {
        root: darken(one, 0.3 * shift),
        tip: darken(one, 0.75 * shift),
        band: { from: 0.8, end: one.clone().lerp(SHEEN, 0.27 * shift) },
    };
}

/** All around the neck but for the front, down over the shoulders, the chest and the back. */
export function createMantle(one: THREE.Color): THREE.BufferGeometry[] {
    const feathers = ROWS.flatMap(({ root, tip, count, wide }, row) =>
        Array.from({ length: count }, (_, index) => {
            const seed = row * 40 + index;
            const share = (index + 0.5) / count;
            const around = OPEN + share * (Math.PI * 2 - OPEN * 2);
            const size = 1 + 0.22 * getLeft(around);
            const end = root + (tip - root) * (0.92 + 0.2 * scatter(seed + 9));
            const askew = 0.12 * (scatter(seed + 3) - 0.5);
            const parts = [0, 0.35, 0.72, 1];
            const spine = parts.map((part) => {
                const at = placeOnMantle(around + askew * part, root + (end - root) * part);
                // Its tip lies on the roots of the next row.
                const lift = 0.006 + 0.026 * part;
                return at.add(
                    new THREE.Vector3(Math.cos(around) * lift, lift * 0.8, Math.sin(around) * lift),
                );
            });
            const [first, last] = [spine[0] as THREE.Vector3, spine[3] as THREE.Vector3];
            const along = last.clone().sub(first).normalize();
            const aside = new THREE.Vector3(-Math.sin(around), 0, Math.cos(around));
            const out = aside.clone().cross(along).normalize();
            if (out.y + Math.cos(around) * out.x + Math.sin(around) * out.z < 0) out.negate();
            return createFeather({
                spine,
                widths: [0.5, 1, 0.74, 0].map((width) => width * wide * size),
                out,
                look: lookLikeRaven(one, seed),
                fold: 0.26,
            });
        }),
    );
    // What one sees between them, and against which the arms are seen from below.
    const lining = createUpright(
        [
            [0.41, -0.03, 0.1, 0.19, 0.3],
            [0.5, -0.02, 0.1, 0.17, 0.275],
            [0.565, -0.01, 0.09, 0.13, 0.215],
            [0.595, 0, 0.07, 0.085, 0.1],
        ],
        14,
        { start: -0.08 },
    );
    return [...feathers, paintShape(lining, () => paint.copy(one).multiplyScalar(0.3), 0.1)];
}

/** Links along the open edge of the mantle on the left, from the collar down to where the coat is closed. */
export const createMantleChain = (one: THREE.Color): THREE.BufferGeometry[] =>
    [0.16, 0.3, 0.44, 0.58, 0.72, 0.86].map((part, index) => {
        const { x, y, z } = placeOnMantle(-OPEN - 0.06, part);
        const size = index % 2 ? 0.026 : 0.036;
        return createBlock([x + 0.04, y + 0.03, z], [0.016, size, size], one, [0.785, 0, 0.35]);
    });

/** How large the feathers on either arm are, and how far they reach down along it. */
const ARMS = { left: { size: 1.2, reach: 0.3 }, right: { size: 1, reach: 0.24 } };

/** Over the top of one arm and its outside, in the space of an upper arm. */
export function createShoulderFeathers(
    one: THREE.Color,
    arm: 'left' | 'right',
): THREE.BufferGeometry[] {
    const { size, reach } = ARMS[arm];
    const outside = arm === 'left' ? 1 : -1;
    const rows = [
        { y: -0.1, count: 6, long: reach },
        { y: -0.17, count: 5, long: reach * 0.85 },
    ];
    return rows.flatMap(({ y, count, long }, row) =>
        Array.from({ length: count }, (_, index) => {
            const seed = 200 + (arm === 'left' ? 50 : 0) + row * 20 + index;
            const spread = ((index + 0.5) / count - 0.5) * 3.6;
            const [x, z] = [Math.sin(spread), Math.cos(spread) * outside];
            const length = long * (0.9 + 0.2 * scatter(seed));
            const spine = [0, 0.35, 0.72, 1].map((part) => {
                const far = 0.07 + (0.03 + 0.045 * ramp(part, 0, 1)) * size * (0.5 + part * 0.5);
                return new THREE.Vector3(x * far, y + length * part, z * far);
            });
            return createFeather({
                spine,
                widths: [0.5, 1, 0.74, 0].map((width) => width * 0.054 * size),
                out: new THREE.Vector3(x, -0.25, z).normalize(),
                look: lookLikeRaven(one, seed),
                fold: 0.26,
            });
        }),
    );
}
