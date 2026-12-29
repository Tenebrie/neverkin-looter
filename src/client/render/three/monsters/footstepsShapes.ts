import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createLoft, mute, placeShape, ramp } from '../loftShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { finishShape, joinParts } from './dockRig.ts';
import { BRASS, INK, LINEN, litFromAbove } from './linerShapes.ts';

// A pair of evening shoes with nobody in them, each 0.65 units long, side by side on y = 0 and pointing to +x. Each hangs
// from the ball of the foot that isn't there, on which it steps, turns and stands on tiptoe.

export type FootstepsBone = 'right' | 'left';

/** How tall the tallest of them is. */
export const FOOTSTEPS_HEIGHT = 0.42;
/** Where the balls of its feet belong. */
export const FOOTSTEPS_FEET = { x: 0.1, z: 0.15 };
/** How far the end of the heel is behind the ball. */
export const HEEL = 0.44;

export const FOOTSTEPS_BONES: Record<FootstepsBone, BoneSpot<FootstepsBone>> = {
    right: { at: [FOOTSTEPS_FEET.x, 0, FOOTSTEPS_FEET.z] },
    left: { at: [FOOTSTEPS_FEET.x, 0, -FOOTSTEPS_FEET.z] },
};

const CREAM = mute(0xf4dfb4, 1, 1);
const PEARL = mute(0xa9b7c8, 1, 1);
const PEARL_LIT = mute(0xe4ecf4, 1, 1);
const SCARLET = mute(0xe8303e, 1, 1);
const SCARLET_LIT = mute(0xff6a68, 1, 1);
const WHITE = new THREE.Color(0xffffff);
const ROSE = mute(0xd98a8e, 1, 1);
const DUSK = mute(0x6f83a6, 1, 1);

type Kind = 'pump' | 'patent' | 'buckled';

/** Each pair is one of these. */
export const FOOTSTEPS_LOOKS = [
    { kind: 'pump', color: SCARLET, lit: SCARLET_LIT, lining: CREAM },
    { kind: 'patent', color: CREAM, lit: WHITE, lining: ROSE },
    { kind: 'buckled', color: PEARL, lit: PEARL_LIT, lining: DUSK },
    { kind: 'pump', color: PEARL, lit: PEARL_LIT, lining: DUSK },
    { kind: 'buckled', color: SCARLET, lit: SCARLET_LIT, lining: CREAM },
    { kind: 'patent', color: PEARL, lit: PEARL_LIT, lining: DUSK },
] as const satisfies readonly {
    kind: Kind;
    color: THREE.Color;
    lit: THREE.Color;
    lining: THREE.Color;
}[];

/** A cross-section of a shoe, from its toe back: where its sole and its top are, how wide it is, and whether one could step in. */
type Section = readonly [x: number, sole: number, top: number, wide: number, isOpen?: boolean];

const SECTIONS: Record<Kind, readonly Section[]> = {
    pump: [
        [0.23, 0.012, 0.05, 0.03],
        [0.14, 0.005, 0.105, 0.098],
        [0.0, 0.005, 0.15, 0.122],
        [-0.09, 0.04, 0.16, 0.112, true],
        [-0.27, 0.17, 0.3, 0.085, true],
        [-0.4, 0.21, 0.39, 0.08, true],
        [-0.45, 0.22, 0.38, 0.045],
    ],
    patent: [
        [0.25, 0.005, 0.08, 0.07],
        [0.18, 0.0, 0.15, 0.125],
        [0.03, 0.0, 0.2, 0.135],
        [-0.09, 0.0, 0.29, 0.12],
        [-0.17, 0.0, 0.34, 0.11, true],
        [-0.37, 0.0, 0.37, 0.105, true],
        [-0.44, 0.0, 0.34, 0.06],
    ],
    buckled: [
        [0.24, 0.01, 0.07, 0.055],
        [0.16, 0.0, 0.13, 0.12],
        [0.02, 0.0, 0.19, 0.13],
        [-0.09, 0.03, 0.24, 0.12, true],
        [-0.26, 0.09, 0.3, 0.1, true],
        [-0.39, 0.11, 0.35, 0.095, true],
        [-0.44, 0.12, 0.33, 0.05],
    ],
};
/** Around a shoe from the middle of its top: that corner falls in where it is open. */
const AROUND = [0, 0.75, 1.5, 2.4, Math.PI, -2.4, -1.5, -0.75];

const paint = new THREE.Color();
const cache = new Map<number, THREE.BufferGeometry>();

/** One pair, built once for each look. */
export function getFootstepsShape(look: number): THREE.BufferGeometry {
    const shape = cache.get(look) ?? createFootstepsShape(FOOTSTEPS_LOOKS[look]!);
    cache.set(look, shape);
    return shape;
}

function createFootstepsShape({
    kind,
    color,
    lit,
    lining,
}: (typeof FOOTSTEPS_LOOKS)[number]): THREE.BufferGeometry {
    const parts: BonePart<FootstepsBone>[] = [];
    const leather = litFromAbove(color, lit, 0.45);
    for (const bone of ['right', 'left'] as const) {
        const add = (shape: THREE.BufferGeometry, by: Paint, shine = 0.06) =>
            parts.push({ bone, shape: finishShape(shape, by, shine) });
        add(createShell(SECTIONS[kind]), (corner, normal, middle) => {
            const isInside =
                Math.abs(middle.z) < 0.05 && middle.x < -0.06 && middle.x > -0.43 && normal.y > 0.2;
            if (isInside)
                return paint.copy(lining).multiplyScalar(0.8 - 0.62 * ramp(corner.x, -0.36, -0.1));
            if (kind === 'patent') {
                if (normal.y < -0.6 || middle.y < 0.03) return paint.copy(INK);
                // One hard glint across the toe, as only patent leather has.
                if (middle.x > 0.06 && middle.x < 0.16 && normal.y > 0.6) return paint.copy(WHITE);
            }
            return leather(corner, normal, middle);
        });
        if (kind === 'pump')
            add(
                createLoft(
                    [
                        { at: [-0.38, 0.25, 0], size: [0.06, 0.05] },
                        { at: [-0.4, 0.1, 0], size: [0.03, 0.028] },
                        { at: [-0.4, 0, 0], size: [0.026, 0.026] },
                    ],
                    { up: [1, 0, 0], sides: 5, end: 0 },
                ),
                leather,
            );
        if (kind === 'patent') {
            // A satin bow instead of laces.
            for (const way of [-1, 1])
                add(
                    createLoft(
                        [
                            { at: [-0.05, 0.27, 0], size: [0.022, 0.025] },
                            { at: [-0.05, 0.29, way * 0.11], size: [0.03, 0.05] },
                        ],
                        { up: [0, 1, 0], sides: 4, end: 0.01 },
                    ),
                    () => paint.copy(SCARLET),
                );
            add(
                createLoft(
                    [
                        { at: [-0.35, 0.05, 0], size: [0.085, 0.1] },
                        { at: [-0.35, 0, 0], size: [0.085, 0.1] },
                    ],
                    { up: [1, 0, 0], sides: 6, end: 0 },
                ),
                () => paint.copy(INK),
            );
        }
        if (kind === 'buckled') {
            add(
                createLoft(
                    [
                        { at: [-0.37, 0.14, 0], size: [0.075, 0.08] },
                        { at: [-0.37, 0, 0], size: [0.055, 0.065] },
                    ],
                    { up: [1, 0, 0], sides: 6, end: 0 },
                ),
                (corner, normal, middle) => leather(corner, normal, middle).multiplyScalar(0.8),
            );
            // A tongue that stands up, and a buckle far too large for it.
            const frame = placeShape(
                createLoft(
                    [
                        { at: [0, -0.012, 0], size: [0.095, 0.125] },
                        { at: [0, 0.02, 0], size: [0.085, 0.115] },
                    ],
                    { up: [1, 0, 0], angles: [0.7, 2.44, 3.84, 5.58], start: 0, end: 0 },
                ),
                [0.0, 0.215, 0],
                [0, 0, -0.36],
            );
            add(frame, litFromAbove(BRASS, mute(0xffe09a, 1, 1), 0.3), 0.12);
            const middle = placeShape(
                createLoft(
                    [
                        { at: [0, 0.015, 0], size: [0.048, 0.07] },
                        { at: [0, 0.026, 0], size: [0.048, 0.07] },
                    ],
                    { up: [1, 0, 0], angles: [0.7, 2.44, 3.84, 5.58], end: 0 },
                ),
                [0.0, 0.215, 0],
                [0, 0, -0.36],
            );
            add(middle, () => paint.copy(color).multiplyScalar(0.75));
            add(
                createLoft(
                    [
                        { at: [-0.05, 0.22, 0], size: [0.018, 0.075] },
                        { at: [-0.12, 0.4, 0], size: [0.016, 0.095] },
                    ],
                    { up: [1, 0, 0], sides: 4, end: 0.02 },
                ),
                (_corner, normal) => paint.copy(normal.x < -0.2 ? lining : LINEN),
            );
        }
    }
    return joinParts(parts, FOOTSTEPS_BONES);
}

function createShell(sections: readonly Section[]): THREE.BufferGeometry {
    const shape = createLoft(
        sections.map(([x, sole, top, wide]) => ({
            at: [x, (sole + top) / 2, 0],
            size: [(top - sole) / 2, wide],
        })),
        { up: [0, 1, 0], angles: AROUND, start: 0.015, end: 0.01 },
    );
    const position = shape.getAttribute('position');
    for (let corner = 0; corner < position.count; corner++) {
        const x = position.getX(corner);
        const open = sections.find(([at, , , , isOpen]) => isOpen && Math.abs(at - x) < 1e-5);
        // Only the line along the middle of its top falls in, down to the sole.
        if (!open || Math.abs(position.getZ(corner)) > 1e-5) continue;
        const [, sole, top] = open;
        if (position.getY(corner) > (sole + top) / 2) position.setY(corner, sole + 0.05);
    }
    shape.computeVertexNormals();
    return shape;
}
