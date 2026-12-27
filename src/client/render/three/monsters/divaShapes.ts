import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createLoft, createUpright, mirrorShape, mute, placeShape, ramp } from '../loftShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { finishShape, joinParts } from './dockRig.ts';
import { down, JOINT, plain, plastic } from './figureShapes.ts';

// The Fountain Diva, 5 units tall, facing +x and standing on y = 0, her right at +z. Above the waist she is a display
// figure of twice the usual size. Below it, her gown is made of arms, tier over tier, and those at its hem reach the
// ground with their hands. She has the horn of a loudspeaker for a mouth, and a broken ring of neon for a crown.

export const HEM_ARMS = 12;
type HemBone = `hem${number}`;
export type DivaBone =
    | HemBone
    | 'waist'
    | 'gown'
    | 'chest'
    | 'head'
    | 'crown'
    | 'rightArm'
    | 'rightElbow'
    | 'rightHand'
    | 'leftArm'
    | 'leftElbow'
    | 'leftHand';

export const DIVA_HEIGHT = 5;
/** How high her waist is. */
export const WAIST = 2.7;
const HEM_TOP = 1.45;
const ARM = { upper: 0.85, lower: 0.85 };

/** Which way an arm of the hem hangs, around her. */
export const getHemTurn = (index: number) => ((index + 0.5) / HEM_ARMS) * Math.PI * 2;

const hem = Object.fromEntries(
    Array.from({ length: HEM_ARMS }, (_, index) => {
        const turn = getHemTurn(index);
        const spot: BoneSpot<DivaBone> = {
            at: [Math.cos(turn) * 0.62, HEM_TOP - WAIST, Math.sin(turn) * 0.62],
            parent: 'gown',
            turn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -turn),
        };
        return [`hem${index}`, spot];
    }),
) as Record<HemBone, BoneSpot<DivaBone>>;

export const DIVA_BONES = {
    waist: { at: [0, WAIST, 0] },
    gown: { at: [0, 0, 0], parent: 'waist' },
    ...hem,
    chest: { at: [0, 0.2, 0], parent: 'waist' },
    head: { at: [0.03, 1.18, 0], parent: 'chest' },
    crown: { at: [-0.05, 0.55, 0], parent: 'head' },
    rightArm: { at: [0, 0.78, 0.46], parent: 'chest' },
    rightElbow: { at: [0, -ARM.upper, 0], parent: 'rightArm' },
    rightHand: { at: [0, -ARM.lower, 0], parent: 'rightElbow' },
    leftArm: { at: [0, 0.78, -0.46], parent: 'chest' },
    leftElbow: { at: [0, -ARM.upper, 0], parent: 'leftArm' },
    leftHand: { at: [0, -ARM.lower, 0], parent: 'leftElbow' },
} as Record<DivaBone, BoneSpot<DivaBone>>;

const paint = new THREE.Color();
const ROSE = mute(0xff8fb8, 1, 1);
const WINE = mute(0x7a2148, 1, 1);
const NEON = new THREE.Color(0xff3d9a);
const MINT = new THREE.Color(0x8dffe0);
const HOLLOW = new THREE.Color(0x14060e);

/** The arms of her gown, darker towards the waist, and as rosy as the light of the fountain at their hands. */
const dyed =
    (dark: number): Paint =>
    (corner, normal, middle) =>
        paint
            .copy(plastic(corner, normal, middle))
            .lerp(ROSE, 0.55)
            .lerp(WINE, dark * ramp(middle.y, -1.1, 0));

/** An arm that hangs down from the origin and flares out towards +x, with an open hand. */
function createGownArm(length: number, flare: number, thick: number): THREE.BufferGeometry[] {
    const at = (part: number): [number, number, number] => [flare * part ** 1.6, -length * part, 0];
    const arm = createLoft(
        [
            { at: at(0), size: [thick * 0.9, thick * 1.25] },
            { at: at(0.3), size: [thick, thick * 1.3] },
            { at: at(0.52), size: [thick * 0.72, thick * 0.85] },
            { at: at(0.66), size: [thick * 0.85, thick] },
            { at: at(0.92), size: [thick * 0.48, thick * 0.55] },
        ],
        { up: [1, 0, 0], sides: 5, start: 0.02, end: 0 },
    );
    const [x, y] = at(0.92);
    const palm = createLoft(
        [
            { at: [x, y, 0], size: [thick * 0.4, thick * 0.5] },
            { at: [x + thick * 0.8, y - thick * 0.75, 0], size: [thick * 0.3, thick * 1.05] },
            { at: [x + thick * 1.9, y - thick * 1.05, 0], size: [thick * 0.22, thick * 1.1] },
            { at: [x + thick * 3.1, y - thick * 1.1, 0], size: [thick * 0.14, thick * 0.7] },
        ],
        { up: [0, 1, 0], sides: 5, start: 0, end: 0.02 },
    );
    return [arm, palm];
}

let shapes: { body: THREE.BufferGeometry; small: THREE.BufferGeometry } | undefined;

/** Her shapes, built once. `small` is too small, or too bright, to cast a shadow. */
export const getDivaShapes = () => (shapes ??= createDivaShapes());

function createDivaShapes() {
    const body: BonePart<DivaBone>[] = [];
    const small: BonePart<DivaBone>[] = [];
    const add = (bone: DivaBone, shape: THREE.BufferGeometry, by: Paint = plastic) =>
        body.push({ bone, shape: finishShape(shape, by) });

    // What holds the gown together, dark behind its arms, on the pole of a stand that nobody was meant to see.
    add(
        'gown',
        createUpright(
            [
                [-1.55, 0, 0.5, 0.5, 0.5],
                [-1.3, 0, 0.62, 0.62, 0.66],
                [-0.4, 0, 0.4, 0.4, 0.46],
                [0.02, 0, 0.24, 0.24, 0.29],
            ],
            10,
            { start: -0.3, end: 0 },
        ),
        () => paint.copy(WINE).multiplyScalar(0.45),
    );
    add(
        'gown',
        createUpright(
            [
                [-WAIST, 0, 0.75, 0.75, 0.75],
                [-WAIST + 0.07, 0, 0.7, 0.7, 0.7],
                [-WAIST + 0.12, 0, 0.08, 0.08, 0.08],
                [-1.3, 0, 0.07, 0.07, 0.07],
            ],
            10,
            { start: 0 },
        ),
        plain(JOINT, 0),
    );
    for (let index = 0; index < HEM_ARMS; index++)
        for (const shape of createGownArm(HEM_TOP - 0.13, 0.5, 0.13))
            add(`hem${index}`, shape, dyed(0.75));
    // Two tiers over it, each arm between two of the one below.
    for (const [count, high, out, length, flare, shift] of [
        [11, -0.68, 0.46, 1.05, 0.5, 0],
        [9, -0.1, 0.2, 0.92, 0.42, 0.5],
    ] as const)
        for (let index = 0; index < count; index++) {
            const turn = ((index + shift) / count) * Math.PI * 2;
            for (const shape of createGownArm(length, flare, 0.115))
                add(
                    'gown',
                    placeShape(
                        finishShape(shape, dyed(0.55)),
                        [Math.cos(turn) * out, high, Math.sin(turn) * out],
                        [0, -turn, 0],
                    ),
                    (corner, normal, middle) => dyed(0.25)(corner, normal, middle),
                );
        }

    // A narrow waist, and shoulders held as if somebody was looking.
    add(
        'waist',
        createUpright(
            [
                [-0.08, 0, 0.23, 0.23, 0.28],
                [0.1, 0, 0.17, 0.17, 0.21],
                [0.26, 0, 0.18, 0.17, 0.22],
            ],
            9,
            { start: 0, end: 0 },
        ),
    );
    add(
        'chest',
        createUpright(
            [
                [-0.02, 0, 0.18, 0.17, 0.22],
                [0.25, 0.04, 0.29, 0.22, 0.31],
                [0.52, 0.06, 0.33, 0.22, 0.38],
                [0.76, 0.01, 0.2, 0.2, 0.42],
                [0.88, 0, 0.12, 0.13, 0.2],
            ],
            10,
            { start: 0, end: 0.02 },
        ),
    );
    add(
        'chest',
        createUpright(
            [
                [0.84, 0, 0.095, 0.095, 0.095],
                [1.22, 0.03, 0.075, 0.075, 0.075],
            ],
            7,
        ),
        plain(JOINT, 0),
    );
    // A long face, tilted back a little, without eyes.
    add(
        'head',
        createUpright(
            [
                [0, 0.1, 0.09, 0.09, 0.08],
                [0.17, 0.08, 0.19, 0.17, 0.16],
                [0.42, 0.03, 0.23, 0.25, 0.21],
                [0.62, -0.03, 0.17, 0.22, 0.17],
                [0.7, -0.06, 0.07, 0.1, 0.08],
            ],
            9,
            { start: 0.02, end: 0.02 },
        ),
    );
    // Her mouth: the horn of a loudspeaker.
    const horn = createLoft(
        [
            { at: [0.2, 0.2, 0], size: [0.05, 0.05] },
            { at: [0.34, 0.2, 0], size: [0.075, 0.075] },
            { at: [0.44, 0.2, 0], size: [0.15, 0.15] },
        ],
        { up: [0, 1, 0], sides: 8, start: 0 },
    );
    small.push({ bone: 'head', shape: finishShape(horn, plain(WINE, 0)) });
    const throat = createLoft(
        [
            { at: [0.435, 0.2, 0], size: [0.13, 0.13] },
            { at: [0.45, 0.2, 0], size: [0.125, 0.125] },
        ],
        { up: [0, 1, 0], sides: 8, end: -0.07 },
    );
    small.push({ bone: 'head', shape: finishShape(throat, () => HOLLOW) });

    // The crown: a ring of neon with a gap in it, and a smaller one that is still whole.
    const tube = (radius: number, from: number, to: number, high: number, color: THREE.Color) => {
        const count = 14;
        const points = Array.from({ length: count + 1 }, (_, index) => {
            const turn = from + ((to - from) * index) / count;
            return {
                at: [-0.12, high + Math.cos(turn) * radius, Math.sin(turn) * radius] as const,
                size: [0.026, 0.026] as const,
            };
        });
        const shape = createLoft(points, { up: [1, 0, 0], sides: 5, start: 0.01, end: 0.01 });
        small.push({ bone: 'crown', shape: finishShape(shape, () => paint.copy(color), 2.6) });
    };
    tube(0.62, 0.5, Math.PI * 2 - 0.12, 0, NEON);
    tube(0.44, -2.4, 2.4, 0, MINT);

    const sides = [
        ['right', (shape: THREE.BufferGeometry) => shape],
        ['left', mirrorShape],
    ] as const;
    for (const [side, turn] of sides) {
        const limb = (bone: DivaBone, rings: Parameters<typeof down>[0], by = plastic) =>
            body.push({
                bone,
                shape: turn(
                    finishShape(
                        createLoft(down(rings), {
                            up: [1, 0, 0],
                            sides: 7,
                            start: 0.02,
                            end: 0.02,
                        }),
                        by,
                    ),
                ),
            });
        limb(
            `${side}Arm`,
            [
                [0.06, 0.07],
                [0, 0.125],
                [-0.08, 0.08],
            ],
            plain(JOINT, 0),
        );
        limb(`${side}Arm`, [
            [-0.05, 0.1],
            [-0.25, 0.115],
            [-0.78, 0.07],
        ]);
        limb(
            `${side}Elbow`,
            [
                [0.06, 0.05],
                [0, 0.078],
                [-0.06, 0.05],
            ],
            plain(JOINT, 0),
        );
        limb(`${side}Elbow`, [
            [-0.05, 0.075],
            [-0.24, 0.085],
            [-0.8, 0.045],
        ]);
        limb(`${side}Hand`, [
            [0, 0.035],
            [-0.15, 0.06, 0.035],
            [-0.24, 0.07, 0.03],
        ]);
        for (const [x, lean, length] of [
            [-0.05, -0.05, 0.24],
            [-0.017, -0.015, 0.29],
            [0.017, 0.015, 0.28],
            [0.05, 0.05, 0.22],
        ] as const) {
            const finger = createLoft(
                [
                    { at: [x, -0.22, 0], size: [0.018, 0.018] },
                    { at: [x + lean, -0.22 - length, -0.03], size: [0.01, 0.01] },
                ],
                { up: [1, 0, 0], sides: 4, end: 0.02 },
            );
            body.push({ bone: `${side}Hand`, shape: turn(finishShape(finger, plastic)) });
        }
    }
    return { body: joinParts(body, DIVA_BONES), small: joinParts(small, DIVA_BONES) };
}
