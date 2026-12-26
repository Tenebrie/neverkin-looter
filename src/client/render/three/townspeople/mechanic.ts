import { getGarment } from '../garments/allGarments.ts';
import { color, createBlock, IRON } from '../garments/garmentShapes.ts';
import { mergeShapes } from '../loftShapes.ts';
import { createBeard, createGoggles, createHairCap } from './headShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

const STEEL = color(0x85888e);

/** Repairs whatever still has most of its parts, and talks to it meanwhile. */
export const mechanic: Townsperson = {
    look: {
        build: { size: 1.02, shoulders: 1.18, waist: 1, hips: 1.12, belly: 1.35 },
        skin: color(0xb98a68),
        under: {
            chest: () => color(0x3c5358),
            upperArm: () => color(0x3c5358),
        },
        hair: {
            head: [
                createHairCap(color(0x3a2a22), { low: -0.07 }),
                createBeard(color(0x3a2a22), 0.03),
            ],
            crest: [...createGoggles(color(0x8a6a3a), color(0x7ab0a4))],
        },
        clothes: [
            getGarment('waders', 0xa3602f, 0x4a3a30),
            getGarment('rubberBoots', 0x34312f, 0x85868a),
            getGarment('ropeBelt', 0x4a3a2c),
            getGarment('workGloves', 0x6b5a48, 0x3a3029),
        ],
    },
    held: {
        right: mergeShapes([
            createBlock([0.07, 0.06, 0], [0.034, 0.34, 0.018], STEEL),
            createBlock([0.07, 0.24, 0], [0.09, 0.05, 0.028], STEEL),
            createBlock([0.1, 0.28, 0], [0.028, 0.06, 0.028], IRON),
            createBlock([0.04, 0.28, 0], [0.028, 0.06, 0.028], IRON),
        ]),
    },
    idle({ now, attention, hands }) {
        const { clock, left, right } = now;
        // Taps the wrench into the other palm, three times, and then looks at the thing again.
        const beat = clock * 1.1;
        const taps = beat % 5 < 3 ? Math.max(0, Math.sin(beat * Math.PI * 2)) : 0;
        moveTo(left, [0.3, 0.1, -0.1]);
        moveTo(right, [0.27, 0.14 + 0.13 * taps, 0.16]);
        hands.right.rotation.set(-1.1 + 0.5 * taps, 0, -0.35);
        // Over the shoulder, while there is someone to talk to.
        moveTo(right, [0.17, 0.33, 0.27], attention);
        moveTo(left, [0.03, 0.05, -0.29], attention);
        hands.right.rotation.x += (0.15 - hands.right.rotation.x) * attention;
        hands.right.rotation.z += (0.9 - hands.right.rotation.z) * attention;
        now.bow = 0.3;
    },
};
