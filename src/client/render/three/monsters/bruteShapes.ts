import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createBlade, createLoft, createUpright, mute, placeShape, ramp } from '../loftShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { createLump, finishShape, finishStripes, joinParts } from './dockRig.ts';
import type { Plate, Surface } from './loosePlates.ts';
import { createPlate } from './loosePlates.ts';

// Ballast, 2.4 units tall, facing +x and standing on y = 0, his right at +z. The boiler that he tended
// has grown onto him, plate by plate. Under the plates he is a big soft man in a striped undershirt,
// with a plaster on his bald head and a heart on his shoulder.

type PlateBone =
    | 'plateRightShoulder'
    | 'plateLeftBack'
    | 'plateLeftShoulder'
    | 'plateRightBack'
    | 'plateChest'
    | 'plateBelly'
    | 'plateHelmet';

export type BruteBone =
    | 'hips'
    | 'head'
    | 'needle'
    | 'leftArm'
    | 'leftElbow'
    | 'rightArm'
    | 'rightElbow'
    | 'leftLeg'
    | 'rightLeg'
    | PlateBone;

export const BRUTE_HEIGHT = 2.4;

/** Which plates he has, and the health at which each drops, from the first to the last. */
export const PLATES: Record<PlateBone, number> = {
    plateRightShoulder: 0.88,
    plateLeftBack: 0.75,
    plateLeftShoulder: 0.62,
    plateChest: 0.5,
    plateRightBack: 0.38,
    plateBelly: 0.27,
    plateHelmet: 0.16,
};

/** His body, from his hips to his neck, in the space of his hips. */
const TORSO: readonly (readonly [
    y: number,
    x: number,
    front: number,
    back: number,
    side: number,
])[] = [
    [-0.08, 0.01, 0.36, 0.38, 0.48],
    [0.15, 0.03, 0.56, 0.44, 0.63],
    [0.38, 0.04, 0.6, 0.48, 0.69],
    [0.6, 0.04, 0.52, 0.55, 0.74],
    [0.82, 0.04, 0.44, 0.58, 0.76],
    [1.0, 0.05, 0.34, 0.46, 0.6],
    [1.1, 0.06, 0.24, 0.26, 0.32],
];

/** Across is the angle from his front to his right, and along is the height. */
const surface: Surface = (across, along, out) => {
    const after = Math.max(
        1,
        TORSO.findIndex(([y]) => y >= along),
    );
    const [one, other] = [TORSO[after - 1], TORSO[after]];
    if (!one || !other) return new THREE.Vector3();
    const part = (along - one[0]) / (other[0] - one[0]);
    const at = (index: 0 | 1 | 2 | 3 | 4) => one[index] + (other[index] - one[index]) * part;
    const cos = Math.cos(across);
    // Where he slopes in towards his neck, out is up as well.
    const slope = ramp(along, 0.75, 1.1);
    return new THREE.Vector3(
        at(1) + cos * ((cos > 0 ? at(2) : at(3)) + out * (1 - slope * 0.5)),
        along + out * slope * 0.8,
        Math.sin(across) * (at(4) + out * (1 - slope * 0.5)),
    );
};

const paint = new THREE.Color();
const SKIN = mute(0x9fb8a4, 0.75, 1);
const CREAM = mute(0xdccaa4, 0.9, 0.88);
const STRIPE = mute(0x4a6c8c, 0.9, 1);
const IRON = mute(0x55606a, 0.9, 1);
const PATCH = mute(0x4f8a86, 0.8, 1);
const BRASS = mute(0xc79a4a, 0.85, 1);
const TROUSERS = mute(0x8a7460, 0.8, 1.05);
const PINK = mute(0xc08a80, 0.9, 1);
const EYE = new THREE.Color(0xf0e8d0);
const DIAL = new THREE.Color(0xf4e6b8);
const DARK = new THREE.Color(0x1c1816);
const HEART = mute(0xd8485a, 0.9, 1);

const plain =
    (color: THREE.Color, dark = 0.35): Paint =>
    (_corner, normal) =>
        paint.copy(color).multiplyScalar(1 - dark * ramp(normal.y, 0.1, -0.9));

interface Built {
    spots: Record<BruteBone, BoneSpot<BruteBone>>;
    body: THREE.BufferGeometry;
    small: THREE.BufferGeometry;
}
const cache = new Map<number, Built>();

/** His shapes, built once for each colour of plates. `small` is too small to cast a shadow. */
export function getBruteShapes(color: number): Built {
    const shapes = cache.get(color) ?? createBruteShapes(color);
    cache.set(color, shapes);
    return shapes;
}

/** Half a ball over a shoulder, or a head, as a boiler's end: open below. */
function createDome(
    at: THREE.Vector3,
    turn: THREE.Quaternion,
    by: Paint,
    width: number,
    top: number,
): Plate {
    const shape = createUpright(
        [
            [-0.12, 0, width * 1.1, width * 1.1, width * 1.1],
            [-0.05, 0, width * 1.12, width * 1.12, width * 1.12],
            [-0.05, 0, width, width, width],
            [top * 0.5, 0, width * 0.86, width * 0.86, width * 0.86],
            [top, 0, width * 0.42, width * 0.42, width * 0.42],
        ],
        8,
        { start: 0.02, end: 0.03 },
    );
    return { at: at.toArray(), turn, shape: finishShape(shape, by, 0, 0.07) };
}

function createBruteShapes(color: number): Built {
    const oxide = mute(color, 0.8, 1);
    const body: BonePart<BruteBone>[] = [];
    const small: BonePart<BruteBone>[] = [];
    const add = (
        list: BonePart<BruteBone>[],
        bone: BruteBone,
        shape: THREE.BufferGeometry,
        by: Paint,
        shine = 0,
    ) => list.push({ bone, shape: finishShape(shape, by, shine) });

    /** Painted iron, lighter where its edges are worn, with rust running down. */
    const sheet =
        (base: THREE.Color): Paint =>
        (corner, normal) =>
            paint
                .copy(base)
                .lerp(DARK, ramp(corner.y, 0, -0.2) * 0.25)
                .multiplyScalar(normal.y < 0.6 && normal.y > -0.5 ? 1.35 : normal.y < 0 ? 0.4 : 1);
    const rivet = plain(BRASS);
    const degrees = (angle: number) => (angle * Math.PI) / 180;
    const plate = (
        from: number,
        to: number,
        low: number,
        high: number,
        base: THREE.Color,
        steps = 3,
    ) =>
        createPlate(surface, [degrees(from), degrees(to)], [low, high], {
            paint: sheet(base),
            rivet,
            steps,
        });
    const lean = (x: number, z: number) =>
        new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0, z));
    const plates: Record<PlateBone, Plate & { parent: BruteBone }> = {
        plateLeftBack: { ...plate(-172, -98, 0.42, 1.04, oxide), parent: 'hips' },
        // One that was patched with another ship's paint.
        plateRightBack: { ...plate(98, 172, 0.42, 1.04, PATCH), parent: 'hips' },
        plateChest: { ...plate(-62, 62, 0.58, 0.98, oxide), parent: 'hips' },
        plateBelly: { ...plate(-52, 52, 0.08, 0.52, IRON), parent: 'hips' },
        plateRightShoulder: {
            ...createDome(new THREE.Vector3(0, 0.1, 0.05), lean(0.4, 0), sheet(oxide), 0.36, 0.26),
            parent: 'rightArm',
        },
        plateLeftShoulder: {
            ...createDome(new THREE.Vector3(0, 0.1, -0.05), lean(-0.4, 0), sheet(IRON), 0.36, 0.26),
            parent: 'leftArm',
        },
        plateHelmet: {
            ...createDome(new THREE.Vector3(0.02, 0.2, 0), lean(0, 0.12), sheet(BRASS), 0.27, 0.24),
            parent: 'head',
        },
    };

    const spots: Record<BruteBone, BoneSpot<BruteBone>> = {
        hips: { at: [0, 0.68, 0] },
        head: { at: [0.3, 1.16, 0], parent: 'hips' },
        needle: { at: [-0.16, 1.24, 0], parent: 'hips' },
        leftArm: { at: [0.08, 0.86, -0.86], parent: 'hips' },
        leftElbow: { at: [0, -0.5, 0], parent: 'leftArm' },
        rightArm: { at: [0.08, 0.86, 0.86], parent: 'hips' },
        rightElbow: { at: [0, -0.5, 0], parent: 'rightArm' },
        leftLeg: { at: [0, 0.68, -0.32] },
        rightLeg: { at: [0, 0.68, 0.32] },
        ...plates,
    };
    for (const [bone, { shape }] of Object.entries(plates) as [PlateBone, Plate][])
        body.push({ bone, shape });

    // A valve wheel on top of the helmet, for letting off steam.
    for (const turn of [0, 1])
        add(
            small,
            'plateHelmet',
            createLoft(
                [-1, 1].map((end) => ({
                    at: [
                        Math.cos(turn * (Math.PI / 2)) * 0.13 * end,
                        0.275,
                        Math.sin(turn * (Math.PI / 2)) * 0.13 * end,
                    ] as const,
                    size: [0.025, 0.03] as const,
                })),
                { sides: 4, start: 0, end: 0 },
            ),
            plain(mute(color, 1, 1.1)),
        );

    // His body in its undershirt, a stripe to each ring, and trousers below.
    body.push({
        bone: 'hips',
        shape: finishStripes(
            createUpright(TORSO, 9, { start: 0, end: 0.02 }),
            9,
            (ring, corner, normal) =>
                paint
                    .copy(ring === 0 ? TROUSERS : ring % 2 === 1 ? CREAM : STRIPE)
                    .multiplyScalar(
                        1 - 0.35 * ramp(normal.y, 0, -0.8) - 0.25 * ramp(corner.y, 0.2, -0.08),
                    ),
        ),
    });

    // A small bald head with worried brows, a plaster, and ears that stick out.
    add(
        body,
        'head',
        createUpright(
            [
                [-0.1, 0.02, 0.15, 0.14, 0.14],
                [0.02, 0.02, 0.21, 0.18, 0.19],
                [0.18, 0.01, 0.19, 0.18, 0.18],
                [0.29, 0, 0.1, 0.11, 0.11],
            ],
            8,
            { start: 0.02, end: 0.03 },
        ),
        plain(SKIN),
    );
    add(small, 'head', createLump([0.24, 0.05, 0], 0.06), plain(PINK));
    for (const side of [-1, 1]) {
        add(small, 'head', createLump([0.18, 0.12, side * 0.085], 0.056, 5), () => EYE, 0.25);
        add(small, 'head', createLump([0.226, 0.11, side * 0.08], 0.026, 4), () => DARK);
        add(small, 'head', createLump([0.01, 0.07, side * 0.21], 0.055, 4), plain(PINK));
        // Brows, high in the middle.
        add(
            small,
            'head',
            createBlade([0.215, 0.215, side * 0.03], [0.17, 0.165, side * 0.15], 0.03, [1, 0.6, 0]),
            plain(mute(0x5a4a40, 1, 1)),
        );
    }
    const plaster = new THREE.BoxGeometry(0.1, 0.014, 0.045).toNonIndexed();
    plaster.deleteAttribute('uv');
    add(small, 'head', placeShape(plaster, [0.06, 0.315, 0.03], [0.1, 0.7, -0.2]), plain(PINK));

    // The pressure gauge behind his head, turned up to where it can be read.
    const gauge = createUpright(
        [
            [-0.14, 0, 0.2, 0.2, 0.2],
            [-0.02, 0, 0.21, 0.21, 0.21],
            [0, 0, 0.17, 0.17, 0.17],
        ],
        8,
    );
    add(body, 'needle', gauge, plain(BRASS));
    const dial = createUpright(
        [
            [-0.03, 0, 0.17, 0.17, 0.17],
            [-0.012, 0, 0.175, 0.175, 0.175],
        ],
        8,
        { end: 0 },
    );
    add(small, 'hips', placeShape(dial, [-0.16, 1.24, 0]), () => DIAL, 0.35);
    add(
        small,
        'needle',
        createBlade([0.03, 0.012, 0], [-0.15, 0.012, 0], 0.03, [0, 1, 0]),
        () => HEART,
        0.5,
    );

    // Arms as thick as he is elsewhere, down to fists in iron cuffs.
    for (const [arm, elbow, side] of [
        ['leftArm', 'leftElbow', -1],
        ['rightArm', 'rightElbow', 1],
    ] as const) {
        add(
            body,
            arm,
            createLoft(
                [
                    { at: [0, 0.12, side * -0.08], size: [0.24, 0.24] },
                    { at: [0, -0.04, 0], size: [0.27, 0.27] },
                    { at: [0, -0.2, 0], size: [0.26, 0.25] },
                    { at: [0, -0.48, 0], size: [0.19, 0.19] },
                ],
                { up: [1, 0, 0], sides: 7, start: 0.08, end: 0.05 },
            ),
            (_corner, normal, middle) =>
                paint
                    .copy(middle.y > -0.03 ? CREAM : middle.y > -0.18 ? STRIPE : SKIN)
                    .multiplyScalar(1 - 0.35 * ramp(normal.y, 0, -0.9)),
        );
        add(
            body,
            elbow,
            createLoft(
                [
                    { at: [0, 0.05, 0], size: [0.18, 0.18] },
                    { at: [0, -0.1, 0], size: [0.24, 0.23] },
                    { at: [0, -0.1, 0], size: [0.3, 0.29] },
                    { at: [0, -0.36, 0], size: [0.33, 0.32] },
                    { at: [0, -0.39, 0], size: [0.27, 0.26] },
                ],
                { up: [1, 0, 0], sides: 8, start: 0.06, end: 0 },
            ),
            (_corner, normal, middle) =>
                paint
                    .copy(middle.y > -0.1 ? SKIN : IRON)
                    .multiplyScalar(
                        (middle.y < -0.36 ? 1.3 : 1) * (1 - 0.3 * ramp(normal.y, 0.2, -1)),
                    ),
        );
        add(
            body,
            elbow,
            createLoft(
                [
                    { at: [0.02, -0.36, 0], size: [0.2, 0.2] },
                    { at: [0.05, -0.5, 0], size: [0.28, 0.27] },
                    { at: [0.05, -0.66, 0], size: [0.25, 0.25] },
                ],
                { up: [1, 0, 0], sides: 7, end: 0.06 },
            ),
            (corner, normal) =>
                paint
                    .copy(SKIN)
                    .lerp(PINK, ramp(corner.y, -0.52, -0.68) * 0.7)
                    .multiplyScalar(1 - 0.3 * ramp(normal.y, 0, -1)),
        );
    }

    for (const bone of ['leftLeg', 'rightLeg'] as const) {
        add(
            body,
            bone,
            createUpright(
                [
                    [-0.68, 0.08, 0.33, 0.22, 0.24],
                    [-0.52, 0.06, 0.28, 0.22, 0.24],
                    [-0.4, 0.02, 0.2, 0.2, 0.2],
                    [-0.4, 0.02, 0.26, 0.25, 0.25],
                    [0, 0, 0.26, 0.27, 0.27],
                ],
                7,
                { start: 0, end: 0.05 },
            ),
            (_corner, normal, middle) =>
                paint
                    .copy(middle.y < -0.4 ? IRON : TROUSERS)
                    .multiplyScalar(1 - 0.35 * ramp(normal.y, 0, -1)),
        );
    }
    // A heart sewn on his left sleeve, under the plate: two lobes and a point, as triangles of x and z.
    const heart = [
        [0, 0.05, 0.09, 0.09, 0.09, 0],
        [0, 0.05, 0.05, 0.11, 0.09, 0.09],
        [0, 0.05, 0.09, 0, 0, -0.12],
    ];
    const patch = new THREE.BufferGeometry();
    patch.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
            heart.flatMap(([ax = 0, az = 0, bx = 0, bz = 0, cx = 0, cz = 0]) => [
                ...[ax, 0, az, bx, 0, bz, cx, 0, cz],
                ...[-ax, 0, az, -cx, 0, cz, -bx, 0, bz],
            ]),
            3,
        ),
    );
    patch.computeVertexNormals();
    add(
        small,
        'leftArm',
        placeShape(patch, [0.02, 0.05, -0.315], [-1.15, 0, 0], 1.3),
        () => HEART,
        0.3,
    );
    return { spots, body: joinParts(body, spots), small: joinParts(small, spots) };
}
