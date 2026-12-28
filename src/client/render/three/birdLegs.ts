import * as THREE from 'three/webgpu';
import type { Plumage, Three } from './birdPlumage.ts';
import { CLAW, paintIn } from './birdPlumage.ts';
import type { Paint } from './loftShapes.ts';
import {
    createBlade,
    createKnob,
    createLoft,
    createUpright,
    mergeShapes,
    paintShape,
    ramp,
} from './loftShapes.ts';
import type { Anatomy } from './personShapes.ts';
import { JOINTS } from './personShapes.ts';
import { ANKLE, bendToe, getDroop, JOINT, TOES } from './birdToes.ts';

// The legs of a bird person: a strong feathered thigh, a heel that bends backwards where a human has a knee, a scaled
// shank and talons.

const paint = new THREE.Color();

/** Where the feathers of a thigh end and its scales begin, from the hip down. */
export const BARE_FROM = -0.35;
/** From one band of scales to the next, and how much of that is the dark line between them. */
const BAND = { every: 0.052, line: 0.006 };

/**
 * What looks like a knee bends back, so that it has the point of a heel behind it. `isFull` is with the feathers that
 * stand off it.
 */
export const createThigh = (isFull: boolean): THREE.BufferGeometry =>
    createUpright(
        [
            ...(isFull
                ? ([
                      [0.05, -0.004, 0.082, 0.1, 0.078],
                      [-0.05, 0.008, 0.098, 0.104, 0.084],
                      [-0.15, 0.012, 0.094, 0.092, 0.077],
                      [-0.24, 0.007, 0.075, 0.073, 0.061],
                      [-0.31, 0.002, 0.056, 0.057, 0.048],
                  ] as const)
                : ([
                      [0.05, -0.004, 0.066, 0.076, 0.066],
                      [-0.05, 0.002, 0.066, 0.07, 0.062],
                      [-0.15, 0.002, 0.06, 0.06, 0.054],
                      [-0.24, 0, 0.052, 0.052, 0.046],
                      [-0.31, 0, 0.046, 0.049, 0.042],
                  ] as const)),
            [BARE_FROM, 0, 0.044, 0.047, 0.04],
            [-JOINTS.leg, 0, 0.034, 0.042, 0.036],
        ],
        8,
        { start: 0.01, end: 0.02 },
    );

/** Thicker at both ends, and ringed with bands of scales. */
export function createShank(): THREE.BufferGeometry {
    const outline = [
        [0.02, 0.034, 0.044, 0.037],
        [-0.05, 0.031, 0.036, 0.031],
        [-0.14, 0.026, 0.03, 0.026],
        [-0.27, 0.0255, 0.029, 0.0255],
        [-0.36, 0.031, 0.034, 0.03],
        [-JOINTS.leg, 0.04, 0.043, 0.038],
    ] as const;
    const at = (y: number) => {
        const next = Math.max(
            1,
            outline.findIndex(([height]) => height <= y),
        );
        const [above, below] = [outline[next - 1] ?? outline[0], outline[next] ?? outline[1]];
        const part = (y - above[0]) / (below[0] - above[0]);
        return [1, 2, 3].map((index) => {
            const [one, two] = [above[index] ?? 0, below[index] ?? 0];
            return one + (two - one) * part;
        }) as [number, number, number];
    };
    const count = Math.floor(JOINTS.leg / BAND.every);
    const rings = Array.from({ length: count }, (_, index) => -index * BAND.every).flatMap((top) =>
        // Each band stands out a little over the line below it.
        [top, top - BAND.every + BAND.line + 0.0002, top - BAND.every + BAND.line].map((y, row) => {
            const less = row === 2 ? 0.0025 : 0;
            const [front, back, side] = at(y);
            return [y, 0.002, front - less, back - less, side - less] as const;
        }),
    );
    return mergeShapes([
        createKnob([-0.002, 0, 0], 0.037, 0.053, 8),
        createUpright([...rings, [-JOINTS.leg, 0.004, ...at(-JOINTS.leg)] as const], 8, {
            start: 0.02,
            end: 0.02,
        }),
    ]);
}

/** The bare part of a leg: light bands with a dark line below each. */
export const paintScales =
    (legs: THREE.Color): Paint =>
    (_corner, normal, middle) => {
        const down = (((-middle.y % BAND.every) + BAND.every) % BAND.every) / BAND.every;
        const isLine = middle.y < -0.03 && down > 1 - BAND.line / BAND.every - 0.02;
        return paint
            .copy(legs)
            .multiplyScalar((1 - 0.3 * ramp(normal.y, 0.1, -0.9)) * (isLine ? 0.5 : 1));
    };

/** Feathers that lie along a thigh, and a ragged edge of them over where its scales begin. */
export function createThighFeathers(thighs: THREE.Color): THREE.BufferGeometry[] {
    const row = (
        count: number,
        [from, reach]: readonly [number, number],
        [to, end]: readonly [number, number],
        width: number,
    ) =>
        Array.from({ length: count }, (_, index) => {
            const around = ((index + (from < -0.2 ? 0.5 : 0)) / count) * Math.PI * 2;
            const [x, z] = [Math.cos(around), Math.sin(around)];
            // Longest behind, where they stand off the heel.
            const long = to - (index % 2) * 0.028 - Math.max(0, -x) * 0.025;
            return paintShape(
                createBlade(
                    [0.006 + x * reach, from, z * reach * 0.85],
                    [x * end - Math.max(0, -x) * 0.012, long, z * end * 0.9],
                    width,
                    [x, 0, z],
                ),
                paintIn(thighs, 0.2),
            );
        });
    return [
        ...row(7, [-0.09, 0.09], [-0.25, 0.082], 0.05),
        ...row(8, [-0.2, 0.074], [-0.33, 0.066], 0.042),
        ...row(9, [-0.28, 0.052], [-0.375, 0.057], 0.034),
    ];
}

/** Toes that bend, each with a claw. Returns what moves them. */
export const growTalons =
    ({ legs }: Plumage): Anatomy['growFoot'] =>
    (ankle, material) => {
        const paintToe: Paint = (_corner, normal, middle) =>
            paint
                .copy(legs)
                .multiplyScalar(
                    (1 - 0.4 * ramp(normal.y, 0.2, -0.9)) *
                        (Math.floor(middle.x / 0.035) % 2 ? 0.84 : 1),
                );
        const add = (parent: THREE.Object3D, shapes: readonly THREE.BufferGeometry[]) =>
            parent.add(new THREE.Mesh(mergeShapes(shapes), material));
        add(ankle, [paintShape(createKnob([0.002, 0.012, 0], 0.037), paintIn(legs))]);
        const toes = TOES.map((toe) => {
            const { long } = toe;
            /** Where the outer joint is. */
            const [out, down] = [long * JOINT.part, JOINT.up - ANKLE];
            const base = new THREE.Group();
            const outer = new THREE.Group();
            base.name = 'toe';
            outer.name = 'toeEnd';
            base.rotation.order = 'YXZ';
            outer.position.set(out, down, 0);
            base.add(outer);
            ankle.add(base);
            /** From the ankle, and from the outer joint. */
            const at = (part: number, up: number): Three => [long * part, up - ANKLE, 0];
            const from = (part: number, up: number): Three => [long * part - out, up - JOINT.up, 0];
            const inner = createLoft(
                [
                    { at: at(0.02, 0.068), size: [0.034, 0.032] },
                    { at: at(0.36, 0.05), size: [0.027, 0.026] },
                    { at: at(JOINT.part, JOINT.up), size: [0.0245, 0.0245] },
                ],
                { up: [0, 1, 0], sides: 6, start: 0.01, end: 0.012 },
            );
            const end = createLoft(
                [
                    { at: from(JOINT.part - 0.04, JOINT.up), size: [0.024, 0.024] },
                    { at: from(0.86, 0.03), size: [0.025, 0.023] },
                    { at: from(1, 0.026), size: [0.017, 0.016] },
                ],
                { up: [0, 1, 0], sides: 6, start: 0.01, end: 0.004 },
            );
            const beyond = (more: number, up: number): Three => [
                long + more - out,
                up - JOINT.up,
                0,
            ];
            const claw = createLoft(
                [
                    { at: beyond(-0.01, 0.036), size: [0.017, 0.013] },
                    { at: beyond(0.034, 0.046), size: [0.014, 0.0105] },
                    { at: beyond(0.066, 0.028), size: [0.008, 0.007] },
                ],
                { up: [0, 1, 0], sides: 5, start: 0.004, end: 0.03 },
            );
            add(base, [paintShape(inner, paintToe)]);
            add(outer, [paintShape(end, paintToe), paintShape(claw, paintIn(CLAW, 0.1), 0.02)]);
            return { toe, base, outer };
        });
        return (pose) => {
            for (const { toe, base, outer } of toes) {
                const bend = bendToe(toe, pose);
                base.rotation.set(0, -bend.angle, -bend.ankle);
                outer.rotation.z = -bend.joint;
            }
            return getDroop(pose);
        };
    };
