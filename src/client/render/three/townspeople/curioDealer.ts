import { getGarment } from '../garments/allGarments.ts';
import { color } from '../garments/garmentShapes.ts';
import { createHairCap } from './headShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

/** Deals in small odd things, in the corner of the yard. */
export const curioDealer: Townsperson = {
    look: {
        build: { size: 1, shoulders: 1, hips: 1, belly: 1 },
        skin: color(0x9a6a4c),
        under: {},
        hair: { head: [createHairCap(color(0x3a2a22))] },
        clothes: [
            getGarment('smock', 0x808080, 0x606060),
            getGarment('trousers', 0x505050, 0x505050),
        ],
    },
    idle({ now }) {
        moveTo(now.left, [0.2, 0.2, -0.2]);
    },
};
