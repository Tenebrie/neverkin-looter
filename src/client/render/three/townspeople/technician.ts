import type * as THREE from 'three/webgpu';
import { getGarment } from '../garments/allGarments.ts';
import { color, createBlock, createTube, darken, paintPlain } from '../garments/garmentShapes.ts';
import { createLoft, mergeShapes, paintShape, ramp } from '../loftShapes.ts';
import { createHairCap, paintHair } from './headShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

const PINK = color(0xe2789a);
const PLUM = color(0x7a4a72);
const CREAM = color(0xe0d2b0);
const DUCK = color(0xf0c030);

/** A round cloud of hair, high on one side of the head. */
const createPuff = (side: number) =>
    createTube(
        [
            [-0.095, 0, 0.07, 0.07, 0.07],
            [-0.045, 0, 0.115, 0.115, 0.115],
            [0.03, 0, 0.122, 0.122, 0.122],
            [0.085, 0, 0.08, 0.08, 0.08],
        ],
        8,
        paintHair(PLUM),
        { start: 0.02, end: 0.025 },
    )
        .rotateX(side * 0.6)
        .translate(-0.06, 0.17, side * 0.19);

/** Large ones, older than the technician. */
const createHeadphones = () => [
    paintShape(
        createLoft(
            [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map((turn) => ({
                at: [0.015, 0.015 + 0.185 * Math.cos(turn), 0.172 * Math.sin(turn)] as const,
                size: [0.026, 0.012] as const,
            })),
            { up: [1, 0, 0], sides: 4, start: 0, end: 0 },
        ),
        paintPlain(CREAM),
    ),
    ...[-1, 1].flatMap((side) =>
        [
            { from: 0.13, to: 0.165, radius: 0.066, one: darken(PLUM, 0.5) },
            { from: 0.165, to: 0.198, radius: 0.058, one: CREAM },
        ].map(({ from, to, radius, one }) =>
            paintShape(
                createLoft(
                    [
                        { at: [0.01, 0, side * from], size: [radius, radius] },
                        { at: [0.01, 0, side * to], size: [radius * 0.9, radius * 0.9] },
                    ],
                    { sides: 8, start: 0, end: 0.006 },
                ),
                paintPlain(one),
            ),
        ),
    ),
];

/** As the one on the desk, which knows the answers. This one gives a second opinion. */
const createDuck = (): THREE.BufferGeometry =>
    mergeShapes([
        createTube(
            [
                [-0.045, 0, 0.055, 0.055, 0.045],
                [-0.005, 0, 0.08, 0.085, 0.062],
                [0.03, -0.01, 0.055, 0.085, 0.045],
            ],
            7,
            paintPlain(DUCK),
            { start: 0, end: 0.012 },
        ),
        createTube(
            [
                [0.035, 0.035, 0.032, 0.032, 0.032],
                [0.07, 0.04, 0.047, 0.045, 0.045],
                [0.1, 0.038, 0.034, 0.034, 0.034],
            ],
            7,
            paintPlain(DUCK),
            { start: 0, end: 0.012 },
        ),
        createBlock([0.095, 0.068, 0], [0.04, 0.016, 0.036], color(0xd8702c)),
        ...[-1, 1].map((side) =>
            createBlock([0.075, 0.085, side * 0.03], [0.014, 0.014, 0.012], color(0x231a1c)),
        ),
    ]);

/**
 * The youngest of the team that looks after the conduit. Listens to what the Bloom hums, and talks
 * it over with a rubber duck.
 */
export const technician: Townsperson = {
    look: {
        build: { size: 0.9, shoulders: 0.96, waist: 1, hips: 1.16, belly: 1.12 },
        skin: color(0xa86c4c),
        // Shows at the shoulders of the jacket.
        under: { upperArm: () => PINK },
        hair: {
            head: [
                createHairCap(PLUM, { low: -0.06 }),
                createPuff(-1),
                createPuff(1),
                ...createHeadphones(),
            ],
        },
        clothes: [
            getGarment('jacket', 0xe2789a, 0xf0dcb0),
            getGarment('paddedTrousers', 0x8a7f9c, 0xd8c8a0),
            getGarment('sneakers', 0xd8c8a0, 0xe2789a),
            getGarment('fingerlessGloves', 0x6a5a78, 0xd8c8a0),
        ],
    },
    held: { left: createDuck().translate(0.02, 0.075, 0) },
    idle({ now, attention, hands }) {
        const { clock, left, right } = now;
        const busy = 1 - attention;
        // One hand on the big lever, never quite still, and now and then at the headphones to listen.
        const round = (clock * 0.085) % 1;
        const listens = ramp(round, 0.55, 0.62) * ramp(round, 0.97, 0.9) * busy;
        const nudge = Math.sin(clock * 0.9) * Math.sin(clock * 2.3);
        moveTo(right, [0.5 + 0.015 * nudge, 0.44 + 0.012 * nudge, 0.2]);
        moveTo(right, [0.05, 0.79, 0.27], listens);
        moveTo(left, [0.27, 0.27, -0.17]);
        // The duck comes closer when it has something to say.
        moveTo(left, [0.25, 0.44, -0.12], listens);
        // Waves, and introduces the duck.
        moveTo(right, [0.16, 0.76, 0.42 + 0.05 * Math.sin(clock * 5)], attention);
        moveTo(left, [0.36, 0.38, -0.14], attention);
        // It looks up at its owner, and then at whoever comes by.
        hands.left.rotation.y = 2.6 * busy;
        now.bow = 0.4 - 0.25 * listens;
    },
};
