import { getGarment } from '../garments/allGarments.ts';
import {
    color,
    createBand,
    createBlock,
    createTube,
    darken,
    paintPlain,
} from '../garments/garmentShapes.ts';
import { createLoft, mergeShapes, paintShape, ramp } from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
import { createHairCap } from './headShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

const SKIN = color(0x98ab76);
const LINEN = color(0xd2c8b2);
const WOOD = color(0xb08a58);
const SOUP = color(0xd07a34);

const APRON = color(0x4678b4);
const SHIRT = color(0xc8bda6);

const apron = getGarment('apron', 0x4678b4, 0xc8bda6);
/** Let out for a barrel of a chest, and wrapped further around. */
const wideApron: Garment = {
    ...apron,
    add: {
        ...apron.add,
        chest: [
            createTube(
                [
                    [0.11, 0, 0.176, 0.14, 0.19],
                    [0.24, 0, 0.198, 0.146, 0.206],
                    [0.36, 0.01, 0.186, 0.146, 0.222],
                    [0.45, 0.005, 0.156, 0.138, 0.228],
                    [0.52, 0, 0.11, 0.115, 0.19],
                    [0.56, 0, 0.07, 0.078, 0.1],
                ],
                12,
                (corner, normal, middle) => {
                    const isBib = normal.x > 0.35 && middle.y < 0.46;
                    return paintPlain(isBib ? APRON : SHIRT)(corner, normal, middle);
                },
                { start: 0 },
            ),
            // A kerchief.
            createBand(0.565, 0.04, [0.085, 0.09, 0.105], color(0xc0564a)),
            ...[-0.085, 0.085].map((z) =>
                createBlock([0.138, 0.495, z], [0.03, 0.13, 0.03], APRON, [0, 0, 0.7]),
            ),
            createBlock([0.196, 0.3, 0], [0.014, 0.075, 0.13], darken(APRON, 0.8)),
        ],
        // Sleeves with room for arms that lift that pot.
        upperArm: [
            createTube(
                [
                    [-0.17, 0, 0.074, 0.074, 0.07],
                    [-0.06, 0, 0.08, 0.078, 0.076],
                    [0.13, 0, 0.066, 0.066, 0.066],
                ],
                8,
                paintPlain(SHIRT),
                { start: 0.025, end: 0.03 },
            ),
        ],
    },
    cloth: (apron.cloth ?? []).map((cloth) => ({
        ...cloth,
        ...{ from: -2, to: 2, columns: 11 },
        rows: cloth.rows.map((row) => ({
            ...row,
            front: row.front + 0.045,
            side: row.side + 0.035,
        })),
    })),
};

/** Tall, and flopped over to the back, where it is widest. */
const createToque = () =>
    mergeShapes([
        createTube(
            [
                [0.085, -0.025, 0.178, 0.168, 0.172],
                [0.19, -0.03, 0.18, 0.168, 0.174],
            ],
            10,
            paintPlain(darken(LINEN, 0.85)),
            { start: 0 },
        ),
        createTube(
            [
                [0.185, -0.03, 0.19, 0.185, 0.185],
                [0.25, -0.045, 0.235, 0.25, 0.24],
                [0.33, -0.06, 0.225, 0.25, 0.235],
                [0.385, -0.07, 0.14, 0.17, 0.15],
            ],
            10,
            paintPlain(LINEN, 0.45),
            { start: 0, end: 0.015 },
        ),
    ]).rotateZ(0.12);

const createTusk = (side: number) =>
    paintShape(
        createLoft(
            [
                { at: [0.135, -0.118, side * 0.046], size: [0.015, 0.015] },
                { at: [0.156, -0.09, side * 0.052], size: [0.013, 0.013] },
            ],
            { up: [1, 0, 0], sides: 5, start: 0, end: 0.035 },
        ),
        paintPlain(color(0xd8ccae)),
    );

const createEar = (side: number) =>
    paintShape(
        createLoft(
            [
                { at: [-0.005, 0, side * 0.13], size: [0.045, 0.02] },
                { at: [-0.03, 0.025, side * 0.19], size: [0.034, 0.014] },
            ],
            { sides: 5, start: 0, end: 0.07 },
        ),
        paintPlain(SKIN),
    );

/** An orc who cooked for a crew of forty, and never learned to make less soup than that. */
export const cook: Townsperson = {
    look: {
        build: { size: 1.1, shoulders: 1.2, waist: 1, hips: 1.12, belly: 1.3 },
        skin: SKIN,
        under: {},
        hair: {
            head: [
                createHairCap(color(0x4a4448), { low: -0.08 }),
                createBlock([0.15, 0.062, 0], [0.03, 0.026, 0.19], darken(SKIN, 0.7)),
                ...[-1, 1].flatMap((side) => [createTusk(side), createEar(side)]),
            ],
            crest: [createToque()],
        },
        clothes: [
            wideApron,
            getGarment('trousers', 0x5c5560, 0x5c5560),
            getGarment('clogs', 0x9a6a44, 0xc8bda6),
        ],
    },
    held: {
        // A bowl, resting on the palm.
        left: mergeShapes([
            createTube(
                [
                    [0.02, 0.05, 0.055, 0.055, 0.055],
                    [0.06, 0.05, 0.105, 0.105, 0.105],
                    [0.1, 0.05, 0.12, 0.12, 0.12],
                ],
                9,
                paintPlain(LINEN),
                { start: 0, end: 0 },
            ),
            createTube(
                [
                    [0.098, 0.05, 0.1, 0.1, 0.1],
                    [0.106, 0.05, 0.1, 0.1, 0.1],
                ],
                9,
                paintPlain(SOUP),
            ),
        ]),
        // A ladle, which points ahead.
        right: mergeShapes([
            createBlock([0.1, 0, 0], [0.32, 0.022, 0.022], WOOD),
            createTube(
                [
                    [-0.035, 0.29, 0.03, 0.03, 0.03],
                    [0, 0.29, 0.055, 0.055, 0.055],
                    [0.022, 0.29, 0.058, 0.058, 0.058],
                ],
                7,
                paintPlain(WOOD),
                { start: 0.01, end: 0 },
            ),
        ]),
    },
    idle({ now, attention, hands }) {
        const { clock, left, right } = now;
        // Stirs, takes a sip, thinks about it, and stirs again.
        const round = (clock * 0.15) % 1;
        const sip = ramp(round, 0.42, 0.54) * (1 - ramp(round, 0.72, 0.86));
        const thinks = ramp(round, 0.56, 0.62) * (1 - ramp(round, 0.76, 0.84));
        const stir = clock * 3.6;
        const { rotation } = hands.right;
        moveTo(left, [0.36, 0.2, -0.14]);
        moveTo(right, [0.4 + 0.03 * Math.cos(stir), 0.48, 0.13 + 0.03 * Math.sin(stir)]);
        rotation.set(0, 1.5, -0.65);
        moveTo(right, [0.35, 0.7, 0.24], sip);
        rotation.y += 0.45 * sip;
        rotation.z += 0.85 * sip;
        now.bow = 0.3 * (1 - sip) - 0.08 * thinks;
        now.look = 0.14 * Math.sin(clock * 2.4) * thinks * (1 - attention);
        // This bowl is for whoever comes by.
        moveTo(left, [0.47, 0.3, -0.12], attention);
        moveTo(right, [0.2, 0.32, 0.35], attention);
        rotation.y *= 1 - attention;
        rotation.z += (1.15 - rotation.z) * attention;
    },
};
