import * as THREE from 'three/webgpu';
import { createLoft, createUpright, mirrorShape, mute } from '../loftShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { finishShape, joinParts } from './dockRig.ts';
import { createBag, down, dullPlastic, JOINT, plain } from './figureShapes.ts';

// A thin display figure 1.6 units tall, facing +x and standing on y = 0, its right at +z. It has no face, and a
// large paper bag. There are a dozen of them at once, so it is made of little.

export type DoorbusterBone =
    | 'hips'
    | 'chest'
    | 'head'
    | 'rightArm'
    | 'leftArm'
    | 'bag'
    | 'rightLeg'
    | 'rightShin'
    | 'leftLeg'
    | 'leftShin';

export const DOORBUSTER_HEIGHT = 1.6;

export const DOORBUSTER_BONES: Record<DoorbusterBone, BoneSpot<DoorbusterBone>> = {
    hips: { at: [0, 0.8, 0] },
    chest: { at: [0, 0.14, 0], parent: 'hips' },
    head: { at: [0, 0.4, 0], parent: 'chest' },
    rightArm: { at: [0, 0.33, 0.16], parent: 'chest' },
    leftArm: { at: [0, 0.33, -0.16], parent: 'chest' },
    bag: { at: [0, -0.56, 0], parent: 'rightArm' },
    rightLeg: { at: [0, -0.02, 0.075], parent: 'hips' },
    rightShin: { at: [0, -0.38, 0], parent: 'rightLeg' },
    leftLeg: { at: [0, -0.02, -0.075], parent: 'hips' },
    leftShin: { at: [0, -0.38, 0], parent: 'leftLeg' },
};

const paint = new THREE.Color();
const PAPER = mute(0xf0e2d2, 1, 0.72);
const STRIPE = mute(0xff3f6e, 0.9, 0.7);
const STRING = new THREE.Color(0x4a3a34);

let shape: THREE.BufferGeometry | undefined;

/** All of it in one, built once. */
export const getDoorbusterShape = () => (shape ??= createDoorbusterShape());

function createDoorbusterShape(): THREE.BufferGeometry {
    const parts: BonePart<DoorbusterBone>[] = [];
    const add = (bone: DoorbusterBone, part: THREE.BufferGeometry, by = dullPlastic) =>
        parts.push({ bone, shape: finishShape(part, by) });
    add(
        'hips',
        createUpright(
            [
                [-0.07, 0, 0.06, 0.06, 0.09],
                [0.02, 0, 0.085, 0.09, 0.13],
                [0.1, 0, 0.06, 0.06, 0.085],
            ],
            7,
            { start: 0.01, end: 0 },
        ),
    );
    add(
        'chest',
        createUpright(
            [
                [-0.03, 0, 0.05, 0.05, 0.07],
                [0.12, 0.01, 0.085, 0.07, 0.11],
                [0.27, 0.01, 0.09, 0.08, 0.145],
                [0.34, 0, 0.05, 0.06, 0.1],
                [0.36, 0, 0.03, 0.03, 0.035],
                [0.42, 0.01, 0.03, 0.03, 0.03],
            ],
            7,
            { start: 0, end: 0 },
        ),
    );
    add(
        'head',
        createUpright(
            [
                [0, 0.02, 0.05, 0.05, 0.045],
                [0.1, 0.02, 0.095, 0.09, 0.075],
                [0.19, 0.005, 0.085, 0.095, 0.075],
                [0.25, 0, 0.035, 0.05, 0.035],
            ],
            7,
            { start: 0.02, end: 0.01 },
        ),
    );
    const limb = (rings: Parameters<typeof down>[0]) =>
        createLoft(down(rings), { up: [1, 0, 0], sides: 5, start: 0.01, end: 0.01 });
    const sides = [
        ['right', (part: THREE.BufferGeometry) => part],
        ['left', mirrorShape],
    ] as const;
    for (const [side, turn] of sides) {
        add(
            `${side}Arm`,
            turn(
                limb([
                    [0.03, 0.03],
                    [-0.02, 0.04],
                    [-0.27, 0.028],
                ]),
            ),
        );
        add(
            `${side}Arm`,
            turn(
                limb([
                    [-0.25, 0.022],
                    [-0.3, 0.022],
                ]),
            ),
            plain(JOINT, 0),
        );
        add(
            `${side}Arm`,
            turn(
                limb([
                    [-0.28, 0.03],
                    [-0.5, 0.02],
                    [-0.58, 0.032, 0.02],
                ]),
            ),
        );
        add(
            `${side}Leg`,
            turn(
                limb([
                    [0.02, 0.05],
                    [-0.1, 0.06],
                    [-0.35, 0.036],
                ]),
            ),
        );
        add(
            `${side}Leg`,
            turn(
                limb([
                    [-0.33, 0.028],
                    [-0.41, 0.028],
                ]),
            ),
            plain(JOINT, 0),
        );
        add(
            `${side}Shin`,
            turn(
                limb([
                    [-0.01, 0.036],
                    [-0.12, 0.044],
                    [-0.34, 0.024],
                ]),
            ),
        );
        // On its toes, as if in heels.
        add(
            `${side}Shin`,
            turn(
                createLoft(
                    [
                        { at: [-0.02, -0.33, 0], size: [0.026, 0.024] },
                        { at: [0.04, -0.37, 0], size: [0.022, 0.03] },
                        { at: [0.12, -0.39, 0], size: [0.012, 0.024] },
                    ],
                    { up: [0, 1, 0], sides: 4, start: 0, end: 0.01 },
                ),
            ),
        );
    }
    const [sack, ...handles] = createBag(
        { top: 0.13, height: 0.36, depth: 0.12, width: 0.27, slack: 1 },
        (_corner, normal, middle) =>
            paint.copy(middle.y < -0.28 ? STRIPE : PAPER).multiplyScalar(normal.y < -0.5 ? 0.6 : 1),
        plain(STRING),
    );
    for (const part of [sack!, ...handles]) parts.push({ bone: 'bag', shape: part });
    return joinParts(parts, DOORBUSTER_BONES);
}
