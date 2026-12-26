import { getGarment } from '../garments/allGarments.ts';
import {
    BRASS,
    color,
    createBand,
    createBlock,
    darken,
    paintPlain,
    SQUARE,
} from '../garments/garmentShapes.ts';
import { createLoft, mergeShapes, paintShape, ramp } from '../loftShapes.ts';
import { createBun, createHairCap, createMoustache } from './headShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

const SKIN = color(0x8f7aa8);
const COPPER_HAIR = color(0xb8542e);
const VISOR = color(0x2fae6a);
const BONE = color(0xe8dfc8);
const PIP = color(0x2a2030);
const CARD_BACK = color(0xa03a48);

/** The green shade that card tables are lit by, worn. */
const createVisor = () => [
    createBand(0.095, 0.036, [0.182, 0.17, 0.176], darken(VISOR, 0.45), 11).translate(-0.024, 0, 0),
    paintShape(
        createLoft(
            [
                { at: [0.11, 0.104, 0], size: [0.012, 0.17] },
                { at: [0.27, 0.062, 0], size: [0.008, 0.125] },
            ],
            { up: [0, 1, 0], angles: SQUARE, start: 0, end: 0 },
        ),
        paintPlain(VISOR),
    ),
];

/** A die, with the one that everybody hopes for on top. */
const createDie = (at: readonly [number, number, number], turn: number) => {
    const [x, y, z] = at;
    return [
        createBlock([x, y, z], [0.055, 0.055, 0.055], BONE, [0, turn, 0]),
        createBlock([x, y + 0.028, z], [0.016, 0.004, 0.016], PIP, [0, turn, 0]),
        createBlock([x + 0.028, y, z], [0.004, 0.014, 0.034], PIP, [0, turn, 0]),
    ];
};

/** Four cards, each a little further round than the last. */
const createFan = () =>
    [-0.45, -0.15, 0.15, 0.45].flatMap((turn, index) => {
        const [y, z] = [0.09 * Math.cos(turn), 0.09 * Math.sin(turn)];
        const x = 0.06 + index * 0.005;
        return [
            createBlock([x, y, z], [0.003, 0.14, 0.085], BONE, [turn, 0, 0]),
            createBlock([x + 0.002, y, z], [0.003, 0.12, 0.066], CARD_BACK, [turn, 0, 0]),
        ];
    });

/**
 * Takes bets outside Innsmouth, under a visor that hides where they look. Rattles the dice by an ear, to
 * hear what they are up to, and throws them only when it can't be put off any longer.
 */
export const gambler: Townsperson = {
    look: {
        build: { size: 1.02, shoulders: 0.98, waist: 0.96, hips: 0.94, belly: 1 },
        skin: SKIN,
        under: {},
        hair: {
            head: [
                createHairCap(COPPER_HAIR, { low: -0.1 }),
                createBun(COPPER_HAIR, [-0.18, 0.05, 0], 0.07),
                ...createMoustache(COPPER_HAIR, 0.09, 0.012),
            ],
            crest: [...createVisor()],
        },
        clothes: [
            getGarment('waistcoat', 0x6a2f58, 0xd0a040),
            getGarment('trousers', 0x2c2a3a, 0x2c2a3a),
            getGarment('shoes', 0x1e1a20, 0xd8d0c0),
            getGarment('sleeveGarters', 0x2fae6a, 0xd0a040),
        ],
    },
    held: {
        left: mergeShapes([
            ...createFan(),
            createBlock([0.06, -0.01, 0], [0.02, 0.02, 0.05], BRASS),
        ]),
        right: mergeShapes([
            ...createDie([0.07, 0.025, -0.025], 0.4),
            ...createDie([0.085, 0.02, 0.045], 1.1),
        ]),
    },
    idle({ now, attention, hands }) {
        const { clock, left, right } = now;
        // The cards stay close to the chest, whoever is asking.
        moveTo(left, [0.24, 0.4, -0.14]);
        const round = (clock * 0.14) % 1;
        const rattles = ramp(round, 0.05, 0.12) * ramp(round, 0.6, 0.54);
        const throws = ramp(round, 0.6, 0.65) * ramp(round, 0.86, 0.74);
        moveTo(right, [0.3, 0.34, 0.14]);
        moveTo(
            right,
            [0.2, 0.68 + 0.022 * Math.sin(clock * 19), 0.24 + 0.014 * Math.cos(clock * 23)],
            rattles,
        );
        moveTo(right, [0.46, 0.27, 0.1], throws);
        hands.right.rotation.x = 0.5 * Math.sin(clock * 17) * rattles;
        hands.right.rotation.z = -0.7 * throws;
        // For company, the hand comes out: your bet.
        moveTo(right, [0.43, 0.36, 0.16], attention * 0.7 * (1 - rattles));
        now.bow = 0.1 + 0.22 * throws;
        now.look = 0.25 * rattles * (1 - attention);
    },
};
