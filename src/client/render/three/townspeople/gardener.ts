import { getGarment } from '../garments/allGarments.ts';
import {
    color,
    createBand,
    createBlock,
    createTube,
    darken,
    paintPlain,
} from '../garments/garmentShapes.ts';
import { createBlade, createLoft, mergeShapes, paintShape, ramp } from '../loftShapes.ts';
import { createHairCap, createMoustache, paintHair } from './headShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

const WHITE = color(0xc4c0b8);
const STRAW = color(0xccab66);
const ROSE = 0xb04a74;
/** Under the sleeves, for where they bend. */
const sleeve = () => color(ROSE);
const LEAF = color(0x7cab4c);
const TIN = color(0x86a8b4);

/** Wide, of straw, with a seedling that took root in the crown. Tipped back, to see the sky. */
const createStrawHat = () =>
    mergeShapes([
        createTube(
            [
                [0.06, 0, 0.35, 0.34, 0.345],
                [0.076, 0, 0.352, 0.342, 0.347],
                [0.105, 0, 0.19, 0.18, 0.185],
            ],
            13,
            paintPlain(STRAW, 0.45),
            { start: 0 },
        ),
        createTube(
            [
                [0.1, 0, 0.182, 0.172, 0.177],
                [0.2, 0, 0.158, 0.15, 0.154],
                [0.235, 0, 0.11, 0.105, 0.108],
            ],
            10,
            paintPlain(STRAW),
            { end: 0.01 },
        ),
        createBand(0.128, 0.045, [0.187, 0.177, 0.182], color(ROSE)),
        createBlock([-0.02, 0.29, 0], [0.014, 0.12, 0.014], darken(LEAF, 0.8)),
        ...[0.4, 2.5, 4.6].map((turn) =>
            paintShape(
                createBlade(
                    [-0.02, 0.33, 0],
                    [-0.02 + 0.2 * Math.cos(turn), 0.395, 0.2 * Math.sin(turn)],
                    0.065,
                    [0, 1, 0],
                ),
                paintPlain(LEAF),
            ),
        ),
    ])
        .rotateZ(0.16)
        .translate(-0.03, 0, 0);

/** Down to the chest, and in front of it. */
const createLongBeard = () =>
    createTube(
        [
            [-0.31, 0.165, 0.02, 0.02, 0.025],
            [-0.24, 0.13, 0.045, 0.04, 0.06],
            [-0.15, 0.06, 0.095, 0.06, 0.1],
            [-0.095, 0.01, 0.148, 0.05, 0.13],
            [-0.02, -0.01, 0.12, 0.04, 0.147],
        ],
        9,
        paintHair(WHITE),
        { start: 0.02, end: 0 },
    );

/** Hangs from its handle, with the spout ahead. */
const createWateringCan = () => {
    const pipe = (points: readonly (readonly [number, number])[], thick: number) =>
        paintShape(
            createLoft(
                points.map(([x, y]) => ({ at: [x, y, 0] as const, size: [thick, thick] as const })),
                { up: [0, 0, 1], sides: 5, start: 0, end: 0 },
            ),
            paintPlain(darken(TIN, 0.8)),
        );
    return mergeShapes([
        createTube(
            [
                [-0.27, 0, 0.105, 0.105, 0.09],
                [-0.09, 0, 0.09, 0.09, 0.078],
            ],
            9,
            paintPlain(TIN),
            { start: 0, end: 0 },
        ),
        createBand(-0.18, 0.025, [0.102, 0.102, 0.088], color(0xc9a24a), 9),
        pipe(
            [
                [-0.08, -0.1],
                [-0.05, -0.01],
                [0.05, -0.01],
                [0.08, -0.1],
            ],
            0.013,
        ),
        pipe(
            [
                [0.08, -0.22],
                [0.2, -0.15],
                [0.3, -0.02],
            ],
            0.02,
        ),
        paintShape(
            createLoft(
                [
                    { at: [0.29, -0.03, 0], size: [0.022, 0.022] },
                    { at: [0.325, 0.015, 0], size: [0.05, 0.05] },
                ],
                { up: [0, 0, 1], sides: 7, start: 0, end: 0.008 },
            ),
            paintPlain(TIN),
        ),
    ]);
};

/** Grows whatever sprouts, wherever it does, and wouldn't dream of weeding the hat. */
export const gardener: Townsperson = {
    look: {
        build: { size: 1, shoulders: 0.86, waist: 1, hips: 0.92, belly: 0.95 },
        skin: color(0x8a5a40),
        under: {
            upperArm: sleeve,
            lowerArm: (_corner, _normal, { y }) => (y < 0 ? sleeve() : undefined),
        },
        hair: {
            head: [
                createHairCap(WHITE, { low: -0.12 }),
                createLongBeard(),
                ...createMoustache(WHITE, 0.085, 0.035),
            ],
            crest: [createStrawHat()],
        },
        clothes: [
            getGarment('smock', ROSE, 0xcdb894),
            getGarment('trousers', 0x6a6250, 0x8a7a5c),
            getGarment('rubberBoots', 0x6e7c4a, 0xcdb894),
        ],
    },
    held: { right: createWateringCan() },
    idle({ now, attention, hands }) {
        const { clock, left, right } = now;
        // Along the row and back, with a rest at the end.
        const round = (clock * 0.11) % 1;
        const pours = ramp(round, 0.04, 0.16) * (1 - ramp(round, 0.62, 0.74)) * (1 - attention);
        const along = Math.sin(((round - 0.1) / 0.58) * Math.PI * 2) * pours;
        moveTo(right, [0.31, 0.45, 0.2]);
        moveTo(right, [0.38, 0.72, 0.16 + 0.1 * along], pours);
        hands.right.rotation.set(0, 0.25 * along, 0.12 - 0.62 * pours);
        now.turn += -0.2 * along;
        now.bow = 0.14;
        // Strokes the beard meanwhile, or leans on the hip.
        moveTo(left, [0.27, 0.47 + 0.035 * Math.sin(clock * 2), -0.05]);
        moveTo(left, [0.04, 0.06, -0.28], pours);
        // A hand to the brim, for whoever comes by.
        moveTo(left, [0.22, 0.88, -0.28], attention);
    },
};
