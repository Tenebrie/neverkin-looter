import type * as THREE from 'three/webgpu';
import { getGarment } from '../garments/allGarments.ts';
import {
    color,
    COPPER,
    createBlock,
    createTube,
    darken,
    IRON,
    paintPlain,
} from '../garments/garmentShapes.ts';
import { createLoft, mergeShapes, paintShape, ramp } from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
import { createHairCap, paintHair } from './headShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

const HAIR = color(0xb8603a);
const CREAM = color(0xcabf9f);
const GREEN = 0x7f9a48;
const RED = color(0xc05040);
const LAMP = [0.2, 0.135, 0] as const;

/** Under the sleeves, for where they bend. */
const sleeve = () => color(GREEN);

/** Thick, plaited, and so stiff that it stands out to the side. */
const createPlait = (side: number) => [
    paintShape(
        createLoft(
            [0, 1, 2, 3, 4, 5, 6].map((index) => {
                const thick = (index % 2 ? 0.066 : 0.046) * (1 - index * 0.03);
                return {
                    at: [
                        -0.02 + index * 0.006,
                        -0.03 - index ** 2 * 0.006,
                        side * (0.13 + index * 0.034),
                    ],
                    size: [thick, thick],
                };
            }),
            { sides: 7, start: 0, end: 0.01 },
        ),
        paintHair(HAIR),
    ),
    createBlock([0.018, -0.255, side * 0.337], [0.075, 0.035, 0.075], RED, [side * 0.7, 0, 0]),
    createBlock([0.018, -0.295, side * 0.362], [0.055, 0.06, 0.055], HAIR, [side * 0.7, 0, 0]),
];

/** A hard hat with a ridge, a brim and a lamp. */
const createHelmet = () => [
    createTube(
        [
            [0.075, 0.005, 0.225, 0.2, 0.2],
            [0.095, 0.005, 0.22, 0.195, 0.195],
        ],
        11,
        paintPlain(darken(CREAM, 0.8)),
        { start: 0, end: 0 },
    ),
    createTube(
        [
            [0.09, -0.02, 0.19, 0.18, 0.183],
            [0.17, -0.02, 0.18, 0.17, 0.172],
            [0.235, -0.02, 0.12, 0.12, 0.115],
        ],
        11,
        paintPlain(CREAM),
        { end: 0.02 },
    ),
    createBlock([-0.02, 0.235, 0], [0.24, 0.045, 0.045], RED),
    createBlock([LAMP[0] - 0.025, LAMP[1], 0], [0.06, 0.09, 0.09], IRON),
];

const jacket = getGarment('jacket', GREEN, 0xcabf9f);
const letOut = (shapes: readonly THREE.BufferGeometry[] = []) =>
    shapes.map((shape) => shape.clone().scale(1.26, 1, 1.2));
/** Let out for someone as wide as a dwarf. The lamp on the helmet comes with it, because it shines. */
const wideJacket: Garment = {
    ...jacket,
    add: {
        ...jacket.add,
        chest: letOut(jacket.add?.chest),
        hips: letOut(jacket.add?.hips),
    },
    shine: {
        head: [createBlock([LAMP[0] + 0.01, LAMP[1], 0], [0.02, 0.075, 0.075], color(0xffe6a8))],
    },
};

/** Cable, from the right shoulder to the left hip. */
const createSling = () => {
    const at = (part: number) => {
        const angle = part * Math.PI * 2;
        const up = Math.sin(angle);
        return [0.225 * Math.cos(angle), 0.36 + 0.205 * up, 0.2 * up - 0.01] as const;
    };
    return paintShape(
        createLoft(
            Array.from({ length: 17 }, (_, index) => ({
                at: at(index / 16),
                size: [0.022, 0.022] as const,
            })),
            { up: [0, 0.6, -0.8], sides: 5 },
        ),
        paintPlain(COPPER),
    );
};

/** A dwarf who has taken apart one of everything, and knows by the sound which part is still good. */
export const partsDealer: Townsperson = {
    look: {
        build: { size: 0.88, shoulders: 1.22, waist: 1, hips: 1.08, belly: 1.15 },
        skin: color(0xc89078),
        under: {
            upperArm: sleeve,
            lowerArm: (_corner, _normal, { y }) => (y < 0 ? sleeve() : undefined),
        },
        hair: {
            head: [
                createHairCap(HAIR, { low: -0.08 }),
                ...createPlait(-1),
                ...createPlait(1),
                ...createHelmet(),
            ],
            chest: [createSling()],
        },
        clothes: [
            wideJacket,
            getGarment('trousers', 0x7a5f4c, 0x9a7a5c),
            getGarment('lacedBoots', 0x8a4a34, 0xcabf9f),
            getGarment('workGloves', 0x9a6a44, 0x6b4a34),
        ],
    },
    held: {
        // A pocket radio, its front towards whoever is ahead.
        left: mergeShapes([
            createBlock([0.02, 0.05, 0], [0.06, 0.13, 0.19], CREAM),
            createBlock([0.053, 0.045, -0.035], [0.008, 0.085, 0.085], darken(CREAM, 0.45)),
            createBlock([0.055, 0.07, 0.055], [0.014, 0.035, 0.035], RED),
            createBlock([0.055, 0.02, 0.055], [0.014, 0.02, 0.05], color(0x3f9a94)),
            createBlock([0.03, 0.21, 0.075], [0.01, 0.22, 0.01], IRON, [0, 0, -0.25]),
            createBlock([0.058, 0.32, 0.075], [0.024, 0.024, 0.024], COPPER),
        ]),
        // A screwdriver, which points ahead.
        right: mergeShapes([
            createBlock([0.02, 0, 0], [0.11, 0.034, 0.034], RED),
            createBlock([0.13, 0, 0], [0.12, 0.012, 0.012], color(0xa4a8ac)),
        ]),
    },
    idle({ now, attention, hands }) {
        const { clock, left, right } = now;
        // Turns a screw at the back, and then shakes it, to hear whether anything is loose.
        const round = (clock * 0.13) % 1;
        const busy = 1 - attention;
        const lifts = ramp(round, 0.52, 0.6) * (1 - ramp(round, 0.88, 0.97)) * busy;
        const shakes = ramp(round, 0.6, 0.63) * (1 - ramp(round, 0.71, 0.75)) * busy;
        const shake = Math.sin(clock * 19) * shakes;
        moveTo(left, [0.37, 0.24, -0.1]);
        moveTo(right, [0.28, 0.32, 0.17]);
        hands.left.rotation.set(0, -0.35, 0.2);
        hands.right.rotation.set(Math.sin(clock * 5) * 0.9 * (busy - lifts), 0.95, -0.1);
        moveTo(left, [0.43, 0.55 + 0.025 * shake, -0.13], lifts);
        hands.left.rotation.x = 0.25 * shake;
        moveTo(right, [0.25, 0.24, 0.22], lifts);
        now.bow = 0.2 * (1 - lifts);
        // The better ear.
        now.look = -0.45 * lifts;
        // It works! Up it goes, for everyone to see.
        moveTo(left, [0.43, 0.56, -0.25], attention);
        hands.left.rotation.y *= busy;
        moveTo(right, [0.16, 0.14, 0.33], attention);
        hands.right.rotation.y *= busy;
        hands.right.rotation.z += 0.7 * attention;
    },
};
