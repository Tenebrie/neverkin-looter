import { getGarment } from '../garments/allGarments.ts';
import { color, createBlock, createTube, paintPlain } from '../garments/garmentShapes.ts';
import { mergeShapes } from '../loftShapes.ts';
import { createBun, createGlasses, createHairCap, createPeakedCap } from './headShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

const SILVER = color(0x9a9a9e);
const PAPER = color(0xc9c0a8);

/**
 * Keeps the left-luggage office, in the uniform of a railway that drowned long ago, and writes down
 * everything that anyone ever left here.
 */
export const clerk: Townsperson = {
    look: {
        build: { size: 0.96, shoulders: 0.94, waist: 1, hips: 1.04, belly: 1.08 },
        skin: color(0x9a6a4c),
        under: {},
        hair: {
            head: [
                createHairCap(SILVER, { low: -0.1 }),
                createBun(SILVER, [-0.17, -0.02, 0], 0.062),
                ...createGlasses(color(0xa8874a), color(0xa9c4c8)),
            ],
            crest: [...createPeakedCap(color(0x2f4660), color(0xa8874a))],
        },
        clothes: [
            getGarment('waistcoat', 0x2f4660, 0xa8874a),
            getGarment('trousers', 0x2a2e38, 0x2a2e38),
            getGarment('shoes', 0x1e1c1e, 0x4a4440),
            getGarment('sleeveGarters', 0x7a2f34, 0xa8874a),
        ],
    },
    held: {
        // A ledger, and a pencil.
        left: mergeShapes([
            createBlock([0.09, 0.03, 0.05], [0.26, 0.018, 0.2], color(0x6a2f34)),
            createBlock([0.09, 0.045, 0.05], [0.24, 0.016, 0.18], PAPER),
            createBlock([0.13, 0.055, 0.05], [0.09, 0.004, 0.12], color(0x6f6a60)),
        ]),
        right: createTube(
            [
                [-0.02, 0, 0.008, 0.008, 0.008],
                [0.12, 0, 0.008, 0.008, 0.008],
            ],
            5,
            paintPlain(color(0xc08a3c)),
            { start: 0.02, end: 0 },
        ).translate(0.07, 0, 0),
    },
    idle({ now, attention, hands }) {
        const { clock, left, right } = now;
        // A line at a time, with a pause to think after each.
        const line = (clock * 0.32) % 1;
        const writes = line < 0.7 ? 1 - attention : 0;
        const along = Math.min(1, line / 0.7);
        moveTo(left, [0.27, 0.3, -0.17]);
        moveTo(right, [
            0.29,
            0.37 + 0.006 * Math.sin(clock * 21) * writes,
            -0.12 + 0.11 * along + 0.008 * Math.sin(clock * 17) * writes,
        ]);
        // With whoever comes by, the pencil waits in the air.
        moveTo(right, [0.24, 0.4, 0.18], attention * 0.8);
        hands.left.rotation.z = 0.35;
        hands.right.rotation.z = 0.5;
        now.bow = line < 0.7 ? 0.42 : 0.12;
    },
};
