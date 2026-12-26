import * as THREE from 'three/webgpu';
import { getGarment } from '../garments/allGarments.ts';
import {
    BRASS,
    color,
    createBand,
    createBlock,
    createTube,
    paintPlain,
} from '../garments/garmentShapes.ts';
import { createBlade, mergeShapes, paintShape, ramp } from '../loftShapes.ts';
import { createHairCap, paintHair } from './headShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

const PEARL = color(0xd9cfd2);
const CORAL = color(0xd9705e);
const SKIN = color(0x9accb4);
const TEAL = color(0x2f8f98);
const FIN = color(0x3aa0b0);
const LINEN = color(0xcfc6b0);

const paint = new THREE.Color();

/** Hair pinned up in turns, each smaller than the one below, as the shell of a whelk. */
const createWhelk = (one: THREE.Color) =>
    createTube(
        [0.182, 0.142, 0.09].flatMap((wide, turn) => {
            const [y, x] = [0.095 + turn * 0.068, -0.045 - turn * 0.05];
            return [
                [y, x, wide * 0.8, wide * 0.8, wide * 0.8],
                [y + 0.034, x - 0.016, wide, wide, wide],
            ] as const;
        }),
        9,
        paintHair(one),
        { start: 0, end: 0.05 },
    ).rotateX(0.14);

/** Where others have ears. Spread wide and tilted up, so that they show from above. */
const createFins = () =>
    [-1, 1].flatMap((side) =>
        [
            { up: 0.23, out: 0.17, back: 0.05 },
            { up: 0.14, out: 0.28, back: 0.08 },
            { up: 0.03, out: 0.29, back: 0.1 },
            { up: -0.07, out: 0.2, back: 0.1 },
        ].map(({ up, out, back }) =>
            paintShape(
                createBlade(
                    [0, 0, side * 0.12],
                    [-back, up, side * (0.12 + out)],
                    0.085,
                    [1, 0.5, 0],
                ),
                (corner) => paint.copy(SKIN).lerp(FIN, ramp(Math.abs(corner.z), 0.18, 0.36)),
            ),
        ),
    );

/**
 * Runs Innsmouth, as her family always has. Hears every rumour in town with ears like these, and
 * passes on only the good ones.
 */
export const bartender: Townsperson = {
    // The ferry's floor, and a crate on it: the counter is high.
    raised: 0.55,
    look: {
        build: { size: 1.07, shoulders: 0.9, waist: 1, hips: 0.88, belly: 0.95 },
        skin: SKIN,
        under: {},
        hair: {
            head: [
                createHairCap(PEARL, { low: -0.09 }),
                ...createFins(),
                // Lipstick, on a small smile.
                ...[-1, 1].map((side) =>
                    createBlock([0.123, -0.1, side * 0.015], [0.02, 0.016, 0.034], CORAL, [
                        side * -0.35,
                        0,
                        0,
                    ]),
                ),
                // One eyebrow knows more than the other.
                createBlock([0.153, 0.062, 0.058], [0.016, 0.014, 0.06], PEARL, [0.2, 0, 0]),
                createBlock([0.153, 0.072, -0.058], [0.016, 0.014, 0.06], PEARL, [0.12, 0, 0]),
            ],
            crest: [createWhelk(PEARL)],
            // Pearls, from when there were oysters.
            chest: [
                createBand(0.572, 0.022, [0.078, 0.078, 0.082], PEARL),
                createBlock([0.095, 0.548, 0], [0.024, 0.044, 0.036], BRASS, [0, 0, 0.4]),
            ],
        },
        clothes: [
            getGarment('apron', 0xcfc0a0, 0x2f8f98),
            getGarment('trousers', 0x4a3a44, 0x4a3a44),
            getGarment('shoes', 0x2a2426, 0x5a4440),
        ],
    },
    held: {
        // A glass, and the cloth that polishes it.
        left: createTube(
            [
                [-0.05, 0, 0.034, 0.034, 0.034],
                [0.1, 0, 0.05, 0.05, 0.05],
            ],
            7,
            paintPlain(color(0xb4d4d0)),
            { start: 0, end: -0.12 },
        ).translate(0.075, 0.02, 0.02),
        right: mergeShapes([
            createBlock([0.05, 0.015, 0], [0.11, 0.035, 0.09], LINEN, [0, 0.3, 0.1]),
            createBlock([0.05, -0.06, 0.035], [0.09, 0.14, 0.02], LINEN, [0.15, 0.3, 0]),
            createBlock([0.05, -0.115, 0.043], [0.092, 0.018, 0.022], TEAL, [0.15, 0.3, 0]),
        ]),
    },
    idle({ now, attention, hands }) {
        const { clock, left, right } = now;
        // Polishes, and then holds the glass up to the light to see if it is worth it.
        const round = (clock * 0.1) % 1;
        const up = ramp(round, 0.62, 0.7) * ramp(round, 0.96, 0.88) * (1 - attention);
        const rub = clock * 5;
        moveTo(left, [0.27, 0.34, -0.1]);
        moveTo(right, [
            0.31 + 0.025 * Math.cos(rub),
            0.38 + 0.03 * Math.sin(rub),
            0.04 + 0.012 * Math.cos(rub),
        ]);
        moveTo(left, [0.34, 0.66, -0.16], up);
        moveTo(right, [0.25, 0.3, 0.17], up);
        // For company, the glass goes up and the cloth goes down on the counter.
        moveTo(left, [0.3, 0.52, -0.24], attention);
        moveTo(right, [0.44, 0.33, 0.2], attention);
        hands.left.rotation.z = -0.25 * (1 - up) * (1 - attention);
        hands.left.rotation.x = -0.2 * attention;
        now.bow = 0.32 - 0.5 * up;
    },
};
