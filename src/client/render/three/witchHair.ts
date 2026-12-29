import * as THREE from 'three/webgpu';
import type { Paint } from './loftShapes.ts';
import {
    createKnob,
    createLoft,
    createUpright,
    mergeShapes,
    paintShape,
    placeShape,
    ramp,
} from './loftShapes.ts';
import type { PersonLook } from './personShapes.ts';
import { createBeard, createBun, createHairCap, paintHair } from './townspeople/headShapes.ts';

// The copper hair of every Hexdealer, on two legs or four.

const COPPER = new THREE.Color(0x96502f);
const COPPER_DARK = new THREE.Color(0x5a2c1d);
export const BROW_COLOR = new THREE.Color(0x4a2417);
const BRASS = 0x94743f;
const paint = new THREE.Color();

type Hair = PersonLook['hair'];

/** Long copper hair with a parting. */
export function createHerHair(): Hair {
    // Copper hair: a cap with a parting, a fringe to one side, and two locks in front of her ears.
    const paintLong: Paint = (corner, normal) =>
        paint
            .copy(COPPER_DARK)
            .lerp(COPPER, ramp(normal.y, -0.7, 0.5))
            .multiplyScalar(1 - 0.25 * ramp(corner.y, -0.05, -0.2));
    const cap = createUpright(
        [
            [-0.15, -0.1, 0.03, 0.08, 0.115],
            [-0.05, -0.065, 0.06, 0.13, 0.165],
            [0.05, -0.035, 0.18, 0.16, 0.178],
            [0.12, -0.03, 0.165, 0.155, 0.16],
            [0.18, -0.03, 0.1, 0.11, 0.11],
        ],
        10,
        { start: 0.01, end: 0.03 },
    );
    const lock = (
        points: readonly (readonly [number, number, number])[],
        width: number,
        up: readonly [number, number, number],
    ) =>
        createLoft(
            points.map((at, index) => ({
                at,
                size: [width * 0.5, width * (index === 1 ? 1.1 : 0.85)] as const,
            })),
            { up, sides: 5, start: 0.01, end: width * 2 },
        );
    const fringe = [
        lock(
            [
                [0.09, 0.14, 0.05],
                [0.152, 0.108, 0.01],
                [0.14, 0.084, -0.07],
            ],
            0.045,
            [1, 0.3, 0],
        ),
        lock(
            [
                [0.08, 0.14, 0.07],
                [0.134, 0.1, 0.095],
                [0.11, 0.05, 0.14],
            ],
            0.04,
            [1, 0.3, 0.4],
        ),
    ];
    const sideLocks = [-1, 1].map((sign) =>
        lock(
            [
                [0.055, 0.08, sign * 0.14],
                [0.075, -0.06, sign * 0.155],
                [0.085, -0.2, sign * 0.15],
            ],
            0.04,
            [0.4, 0, sign],
        ),
    );
    // It hangs down her back in heavy locks that end in a flick.
    const locks = (
        [
            [0, 0.5],
            [-0.075, 0.46],
            [0.075, 0.46],
            [-0.14, 0.36],
            [0.14, 0.36],
        ] as const
    ).map(([z, length]) =>
        createLoft(
            [
                { at: [0.02, 0.03, z * 0.9], size: [0.04, 0.06] },
                { at: [-0.09, -0.12, z * 1.1], size: [0.05, 0.072] },
                { at: [-0.115, -length * 0.65, z * 1.25], size: [0.045, 0.06] },
                { at: [-0.15, -length, z * 1.35], size: [0.03, 0.035] },
            ],
            { up: [-1, 0.3, 0], sides: 5, start: 0.02, end: 0.09 },
        ),
    );

    return {
        head: [cap, ...fringe, ...sideLocks].map((one) => paintShape(one, paintLong, 0.07)),
        hair: [
            paintShape(
                mergeShapes(locks),
                (corner, normal) =>
                    paint
                        .copy(COPPER_DARK)
                        .lerp(COPPER, ramp(normal.y - normal.x * 0.7, -0.5, 0.7))
                        .multiplyScalar(1 - 0.3 * ramp(corner.y, -0.05, 0.05)),
                0.08,
            ),
        ],
    };
}

/** Short at the sides, swept over to one, with a beard and a small knot at the back. */
export function createHisHair(): Hair {
    const sweep = [0, 1, 2].map((index) =>
        createLoft(
            [
                { at: [0.02, 0.16, 0.08 - index * 0.05], size: [0.035, 0.05] },
                { at: [0.112, 0.15, 0.04 - index * 0.055], size: [0.04, 0.055] },
                { at: [0.162, 0.088, -0.02 - index * 0.045], size: [0.02, 0.028] },
            ],
            { up: [0.6, 1, 0], sides: 5, start: 0.02, end: 0.05 },
        ),
    );
    return {
        head: [
            createHairCap(COPPER, { low: -0.1 }),
            createBun(COPPER, [-0.165, 0.06, 0], 0.05),
            createBeard(COPPER_DARK, 0.015),
        ],
        crest: sweep.map((one) => paintShape(one, paintHair(COPPER), 0.07)),
    };
}

/** One curl, a facet or two of a cloud: where it is, and how large. */
const createCurl = (at: readonly [number, number, number], radius: number, index: number) =>
    placeShape(
        createKnob([0, 0, 0], radius, radius * 0.9),
        at,
        [Math.sin(index * 1.3) * 0.5, index * 0.7, Math.sin(index * 2.1) * 0.5],
        [1, 0.66, 1],
    );

/** A cloud of curls that a hat can barely hold down, and a brass moon at each ear. */
export function createTheirHair(): Hair {
    const paintCurls: Paint = (corner, normal) =>
        paint
            .copy(COPPER_DARK)
            .lerp(COPPER, ramp(normal.y, -0.8, 0.5))
            .multiplyScalar(1 - 0.25 * ramp(corner.y, 0, -0.2));
    const cloud = createUpright(
        [
            [-0.17, -0.12, 0.03, 0.1, 0.15],
            [-0.1, -0.09, 0.06, 0.16, 0.215],
            [0, -0.07, 0.07, 0.18, 0.225],
            [0.07, -0.04, 0.16, 0.18, 0.2],
            [0.13, -0.035, 0.165, 0.16, 0.165],
            [0.18, -0.035, 0.1, 0.11, 0.11],
        ],
        11,
        // Open below, where it is around the neck.
        { end: 0.02 },
    );
    /** In rows around the back of the head, from one temple to the other. */
    const createRow = (
        count: number,
        { y, out, radius, reach }: { y: number; out: number; radius: number; reach: number },
    ) =>
        Array.from({ length: count }, (_, index) => {
            const around = Math.PI + ((index + 0.5) / count - 0.5) * 2 * reach;
            const wobble = Math.sin(index * 2.4 + y * 30);
            return createCurl(
                [-0.06 + Math.cos(around) * out * 0.85, y + wobble * 0.018, Math.sin(around) * out],
                radius * (1 + wobble * 0.15),
                index,
            );
        });
    const fringe = [
        createCurl([0.12, 0.105, 0.07], 0.045, 1),
        createCurl([0.135, 0.1, 0.0], 0.04, 4),
        createCurl([0.115, 0.11, -0.07], 0.047, 2),
    ];
    const moons = [-1, 1].map((side) => {
        const points = Array.from({ length: 5 }, (_, index) => {
            const angle = Math.PI * (0.85 + (index / 4) * 1.3);
            return {
                at: [Math.cos(angle) * 0.035, Math.sin(angle) * 0.035, 0] as const,
                size: [0.005, 0.003 + 0.013 * Math.sin((index / 4) * Math.PI)] as const,
            };
        });
        return paintShape(
            createLoft(points, { up: [0, 0, 1], sides: 4, start: 0.004, end: 0.004 }),
            () => paint.setHex(BRASS).multiplyScalar(1.25),
            0,
        ).translate(0.05, -0.1, side * 0.165);
    });
    return {
        head: [
            ...[
                cloud,
                // Inside of where a hat would be, and below its brim.
                ...createRow(9, { y: 0.128, out: 0.11, radius: 0.043, reach: Math.PI }),
                ...createRow(8, { y: -0.095, out: 0.235, radius: 0.07, reach: 1.7 }),
                ...fringe,
            ].map((one) => paintShape(one, paintCurls, 0.09)),
            ...moons,
        ],
        // What only a hat with room in it leaves standing: on top, and level with its brim.
        crest: [
            ...createRow(5, { y: 0.165, out: 0.06, radius: 0.05, reach: Math.PI }),
            ...createRow(9, { y: -0.01, out: 0.225, radius: 0.066, reach: 1.8 }),
        ].map((one) => paintShape(one, paintCurls, 0.09)),
        // The lowest ones bounce.
        hair: createRow(7, { y: -0.175, out: 0.19, radius: 0.064, reach: 1.45 }).map((one) =>
            paintShape(one.translate(0.1, 0, 0), paintCurls, 0.09),
        ),
    };
}
