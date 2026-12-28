import * as THREE from 'three/webgpu';
import type { Plumage, Three } from './birdPlumage.ts';
import { isMarked, paintIn } from './birdPlumage.ts';
import { createPlume } from './facetedSkin.ts';
import {
    createBlade,
    createLoft,
    mergeShapes,
    mirrorShape,
    paintShape,
    ramp,
} from './loftShapes.ts';
import { createLyingChain } from './lyingChain.ts';
import type { GrowingPlaces, Growth } from './personShapes.ts';
import { createSpring } from './spring.ts';

// The wings of a bird person, which are apart from the arms, and folded behind them.

const paint = new THREE.Color();

/** One wing, folded: short feathers over longer ones, from the shoulder down. Made for the right side. */
function createWing({ main, dark, pale, isSpeckled }: Plumage): THREE.BufferGeometry {
    /** Rows from below to above: how many feathers, how long the first and the last are, and how far out they lie. */
    const rows = [
        { count: 7, long: [0.98, 0.5], width: 0.05, out: 0, one: dark },
        { count: 6, long: [0.56, 0.32], width: 0.05, out: 0.014, one: main },
        { count: 5, long: [0.32, 0.18], width: 0.05, out: 0.028, one: main },
    ] as const;
    const feathers = rows.flatMap(({ count, long: [first, last], width, out, one }, row) =>
        Array.from({ length: count }, (_, index) => {
            const part = index / (count - 1);
            const length = first + (last - first) * part;
            // The longest are on the outside, and all of them point down and a little back.
            const from: Three = [
                -0.02 - part * 0.05,
                -0.02 - row * 0.005,
                0.045 - part * 0.1 + out,
            ];
            const to: Three = [
                -0.12 - part * 0.06 - length * 0.14,
                -length,
                0.1 - part * 0.15 + out + length * 0.05,
            ];
            return paintShape(
                createBlade(from, to, width, [-0.55, 0, 0.83]),
                (_corner, normal, middle) => {
                    const isTip = -middle.y > length * 0.6;
                    const own = isSpeckled && isMarked(middle) ? dark : one;
                    return paint
                        .copy(own)
                        .lerp(pale, isTip && row > 0 ? 0.35 : 0)
                        .multiplyScalar(1 - 0.25 * ramp(normal.y, 0, -0.9));
                },
            );
        }),
    );
    // Where it grows from, under short feathers that lie close.
    const shoulder = createLoft(
        [
            { at: [0.02, 0.03, 0.015], size: [0.022, 0.035] },
            { at: [-0.03, -0.03, 0.03], size: [0.03, 0.068] },
            { at: [-0.07, -0.15, 0.03], size: [0.02, 0.06] },
        ],
        { up: [-1, 0, 0.6], sides: 6, start: 0.02, end: 0.06 },
    );
    const coverts = [-0.6, 0.6, 0].map((aside, index) =>
        paintShape(
            createPlume(
                [-0.015 - (index % 2) * 0.004, 0.035, 0.025 + aside * 0.045],
                [-0.105, -0.17 - (index % 2) * 0.03, 0.05 + aside * 0.08],
                0.042,
                [-0.85, 0.2, 0.55],
            ),
            paintIn(main),
        ),
    );
    return mergeShapes([paintShape(shoulder, paintIn(main)), ...feathers, ...coverts]);
}

/** Where a wing grows from, and how far back it slants by itself, in radians. */
const WING = { x: -0.08, y: 0.5, z: 0.065, slant: 0.27 };

/** Grows both wings, and returns what moves them. They lift as she runs or jumps, and stay over her clothes. */
export function growWings(
    plumage: Plumage,
    { chest, pelvis }: GrowingPlaces,
    material: THREE.Material,
) {
    const shape = createWing(plumage);
    const wings = [-1, 1].map((side) => {
        const wing = new THREE.Group();
        wing.name = 'wing';
        wing.position.set(WING.x, WING.y, side * WING.z);
        wing.add(new THREE.Mesh(side < 0 ? mirrorShape(shape.clone()) : shape, material));
        chest.add(wing);
        const lie = createLyingChain({
            root: { back: -WING.x, up: WING.y },
            links: [{ long: 1, half: 0.13 }],
            above: 0.03,
        });
        return { wing, side, lie };
    });
    const open = createSpring(2.6, 0.6, 1.2);
    const toChest = new THREE.Matrix4();
    const near: THREE.Vector3[] = [];
    const wanted = [0];
    return ({ clock, step, pace, rise, clothes }: Growth) => {
        const spread = open.update(pace * 0.3 + Math.min(1, rise * 2.5), 0, step);
        const breath = Math.sin(clock * 1.9) * 0.012;
        pelvis.updateWorldMatrix(true, false);
        chest.updateWorldMatrix(true, false);
        toChest.copy(chest.matrixWorld).invert().multiply(pelvis.matrixWorld);
        while (near.length < clothes.length) near.push(new THREE.Vector3());
        near.length = clothes.length;
        wanted[0] = WING.slant + spread * 0.3;
        for (const { wing, side, lie } of wings) {
            for (const [index, point] of clothes.entries()) {
                const at = near[index]?.copy(point).applyMatrix4(toChest);
                if (at) at.z -= side * 0.17;
            }
            const [angle = WING.slant] = lie(wanted, near, step);
            wing.rotation.set(
                -side * (0.07 + breath + spread * 0.75),
                side * spread * 0.35,
                WING.slant - angle,
            );
        }
    };
}
