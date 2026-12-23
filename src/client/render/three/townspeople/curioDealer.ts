import { getGarment } from '../garments/allGarments.ts';
import { color, darken } from '../garments/garmentShapes.ts';
import { mergeShapes, ramp } from '../loftShapes.ts';
import {
    charmStrap,
    createLongEars,
    createLongTail,
    createLoupe,
    createMarble,
} from './curioShapes.ts';
import { createHairCap } from './headShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

const SKIN = color(0xb88a6e);
const SAFFRON = color(0xc88a24);
const LILAC = color(0xb5a0cc);
const GOLD = color(0xd0a040);

/**
 * An elf who has been selling the same marble for years. Asks what you would like to know about it,
 * and then tells you something else, behind a hand.
 */
export const curioDealer: Townsperson = {
    look: {
        build: { size: 1.06, shoulders: 0.9, waist: 1, hips: 0.9, belly: 0.95 },
        skin: SKIN,
        // Where a shoulder or an elbow shows through the coat.
        under: {
            upperArm: () => SAFFRON,
            lowerArm: (_corner, _normal, { y }) => (y < 0 ? SAFFRON : undefined),
        },
        hair: {
            head: [
                createHairCap(LILAC, { low: -0.09 }),
                ...createLongEars(SKIN, GOLD),
                ...createLoupe(color(0x9fe8e0)),
            ],
            hair: createLongTail(LILAC, GOLD),
        },
        clothes: [
            getGarment('longCoat', 0xc88a24, 0x9a3f4c),
            getGarment('trousers', 0x5a4660, 0x5a4660),
            getGarment('softBoots', 0x7a3f48, 0xa8874a),
            getGarment('fingerlessGloves', 0x7a3f48, 0xa8874a),
            charmStrap,
        ],
    },
    held: { right: mergeShapes(createMarble(darken(color(0x7ff0dc), 2.2))) },
    idle({ now, attention, hands }) {
        const { clock, left, right } = now;
        // Holds it up to the glass for a while, and then at arm's length, to see if it changed.
        const look = (clock * 0.11) % 1;
        const away = ramp(look, 0.55, 0.65) * ramp(look, 1, 0.9);
        moveTo(left, [0.2, 0.27, -0.03]);
        moveTo(right, [0.31, 0.68 + 0.006 * Math.sin(clock * 1.7), 0.09]);
        moveTo(right, [0.4, 0.55, 0.3], away);
        now.bow = 0.06 - 0.1 * away;
        now.look = -0.35 * away;
        // For whoever comes by, it is there to be seen. What it does is told behind a hand.
        const hush = (clock * 0.12) % 1;
        const secret = ramp(hush, 0.5, 0.58) * ramp(hush, 0.86, 0.78) * attention;
        moveTo(right, [0.4, 0.33 + 0.012 * Math.sin(clock * 1.3), 0.2], attention);
        moveTo(left, [0.22, 0.71, -0.08], secret);
        hands.right.rotation.y = 0.7 * Math.sin(clock * 0.9);
    },
};
