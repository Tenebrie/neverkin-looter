import * as THREE from 'three/webgpu';
import { getGarment } from '../garments/allGarments.ts';
import { color } from '../garments/garmentShapes.ts';
import { mergeShapes, ramp } from '../loftShapes.ts';
import { createHairCap } from './headShapes.ts';
import {
    createClothInHand,
    createFinery,
    createGrandSkirt,
    createNeedle,
    createPuffSleeve,
    createScissorSash,
    createSpoolHair,
    createTape,
    NEEDLE_EYE,
} from './tailorShapes.ts';
import type { Townsperson } from './townsperson.ts';
import { moveTo } from './townsperson.ts';

const POPPY = color(0xb0443a);
const BLUSH = color(0xd9a49a);
const PLUM = color(0x74385a);
const CREAM = color(0xd6c8a8);
const MARIGOLD = color(0xd09a34);
const PERIWINKLE = color(0x7f92d0);

const UP = new THREE.Vector3(0, 1, 0);
/** Where the needle goes in, seen from the hand that holds it: the eye is ahead of that. */
const STITCH = new THREE.Vector3(0.4 - NEEDLE_EYE, 0.275, -0.05);
const thread = new THREE.Vector3();

/** Dresses the whole town, and herself first, so that they can see what is possible. */
export const tailor: Townsperson = {
    look: {
        build: { size: 0.93, shoulders: 1, waist: 1, hips: 1.16, belly: 1.2 },
        skin: color(0x966049),
        // The shoulders, above the sleeves.
        under: { upperArm: (_corner, _normal, { y }) => (y < -0.08 ? POPPY : undefined) },
        hair: {
            head: [createHairCap(CREAM, { low: -0.08 })],
            crest: [
                ...createSpoolHair(CREAM, [PERIWINKLE, MARIGOLD]),
                ...createFinery(color(0xa02c34)),
            ],
            chest: createTape(MARIGOLD),
            upperArm: createPuffSleeve(POPPY, BLUSH),
        },
        clothes: [
            getGarment('gown', 0xb0443a, 0xd9a49a),
            createGrandSkirt(POPPY, BLUSH, PLUM),
            getGarment('heels', 0xb0443a, 0xd9a49a),
            createScissorSash(MARIGOLD),
        ],
    },
    held: {
        left: mergeShapes(createClothInHand(PERIWINKLE, BLUSH)),
        right: mergeShapes(createNeedle(MARIGOLD)),
    },
    idle({ now, attention, hands }) {
        const { clock, left, right } = now;
        // Into the cloth, and out to the side as far as the thread is long.
        const stitch = (clock * 0.3) % 1;
        const pull = ramp(stitch, 0.12, 0.45) * ramp(stitch, 0.95, 0.65);
        moveTo(left, [0.3, 0.22, -0.12]);
        moveTo(right, [0.31, 0.3, 0.03]);
        moveTo(right, [0.27, 0.43, 0.31], pull);
        // The needle waits in the air while she takes someone's measure.
        moveTo(right, [0.24, 0.52 + 0.01 * Math.sin(clock * 1.5), 0.33], attention);
        now.bow = 0.38;
        // The thread always ends in the cloth.
        thread.subVectors(STITCH, right);
        hands.right.scale.y = thread.length();
        hands.right.quaternion.setFromUnitVectors(UP, thread.normalize());
    },
};
