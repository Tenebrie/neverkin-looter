import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createLoft, createUpright, mirrorShape, mute, ramp } from '../loftShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { finishShape, joinParts } from './dockRig.ts';
import type { Place } from './monsterShapes.ts';

// A sofa for three, 1.1 units tall and 2.5 wide, open towards +x and standing on y = 0. Its seat is the bottom of a
// bed that is folded up inside it: three panels, each on a hinge at the end of the last. It has short wooden legs,
// and still wears the plastic it came in, which has torn at the bottom.

const SOFA_LEGS = ['frontRight', 'frontLeft', 'hindRight', 'hindLeft'] as const;
type Leg = (typeof SOFA_LEGS)[number];
export type FloorModelBone = 'heels' | 'frame' | 'back' | 'near' | 'middle' | 'far' | 'tag' | Leg;

export const FLOOR_MODEL_HEIGHT = 1.1;
export const FLOOR_MODEL_LEGS = SOFA_LEGS;
/** How long each panel of the bed is. */
export const PANEL = 0.86;

const LEG = 0.24;
/** Where it stands on when it rears up. */
const HEEL = -0.42;
const leg = (x: number, z: number): BoneSpot<FloorModelBone> => ({
    at: [x - HEEL, 0.02, z],
    parent: 'frame',
});

export const FLOOR_MODEL_BONES: Record<FloorModelBone, BoneSpot<FloorModelBone>> = {
    heels: { at: [HEEL, 0, 0] },
    // Everything above its legs, from the bottom of its frame.
    frame: { at: [0, LEG, 0], parent: 'heels' },
    back: { at: [0.1, 0.3, 0], parent: 'frame' },
    near: { at: [0.5 - HEEL, 0.2, 0], parent: 'frame' },
    middle: { at: [PANEL, 0, 0], parent: 'near' },
    far: { at: [PANEL, 0, 0], parent: 'middle' },
    tag: { at: [0.34 - HEEL, 0.44, 1.27], parent: 'frame' },
    frontRight: leg(0.4, 1.02),
    frontLeft: leg(0.4, -1.02),
    hindRight: leg(-0.42, 1.02),
    hindLeft: leg(-0.42, -1.02),
};

const paint = new THREE.Color();
const WOOD = mute(0x8a5a34, 0.9, 1);
const WRAP = mute(0xdfe8ea, 0.7, 1);
const SHEET = mute(0xe8dfcb, 0.8, 0.98);
const STRIPE = mute(0x8fa3ad, 0.8, 1);
const STAIN = mute(0xa08a5c, 0.8, 0.9);
const PILLOW = mute(0xf2efe6, 0.8, 1);
const INSIDE = mute(0x3a3236, 0.8, 1);
const CARD = mute(0xf0cf5a, 0.9, 1);

/** The mattress: how far it reaches to either side, and how many pairs of stripes it has on each. */
const STRIPES = { width: 0.94, pairs: 3 };

/** Corners of a box as a ring, and of one whose edges are worn round. */
const SQUARE = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4] as const;
const SOFT = [0.35, 1.22, 1.92, 2.79, 3.49, 4.36, 5.06, 5.93] as const;

interface CushionOptions {
    soft?: boolean;
    /** How much thicker it is in the middle. */
    puff?: number;
    /** How many creases run across it, of the plastic that is wrapped around it. */
    creases?: number;
}

/** Rings between the ends of something wrapped, every other one pulled tight. */
const createCreases = (count: number): [part: number, size: number][] =>
    Array.from({ length: count }, (_, index) => {
        const shift = 0.35 * Math.sin(index * 5.3);
        return [-0.86 + (1.72 * (index + 1 + shift)) / (count + 1), index % 2 === 0 ? 0.93 : 1.07];
    });

/** Something box-like, from its middle and half its size, with rounded ends along z. */
function createCushion(
    [x, y, z]: Place,
    [long, high, wide]: Place,
    { soft = true, puff = 1.1, creases = 0 }: CushionOptions = {},
): THREE.BufferGeometry {
    const reach = soft ? 1.08 : Math.SQRT2;
    const ring = (part: number, size: number) => ({
        at: [x, y, z + wide * part] as const,
        size: [high * reach * size, long * reach * size] as const,
    });
    const filled = [ring(-0.5, puff), ring(0.5, puff)];
    const wrapped = createCreases(creases).map(([part, size]) => ring(part, size));
    return createLoft(
        soft
            ? [ring(-1, 0.76), ...(creases > 0 ? wrapped : filled), ring(1, 0.76)]
            : [ring(-1, 1), ring(1, 1)],
        { up: [0, 1, 0], angles: soft ? SOFT : SQUARE, start: 0, end: 0 },
    );
}

const plain =
    (color: THREE.Color, dark = 0.35): Paint =>
    (_corner, normal) =>
        paint.copy(color).multiplyScalar(1 - dark * ramp(normal.y, 0.1, -0.9));

const cache = new Map<number, { body: THREE.BufferGeometry; small: THREE.BufferGeometry }>();

/** Its shapes, built once for each colour of its cloth. `small` is too thin to cast a shadow. */
export function getFloorModelShapes(cloth: number) {
    const shapes = cache.get(cloth) ?? createFloorModelShapes(cloth);
    cache.set(cloth, shapes);
    return shapes;
}

function createFloorModelShapes(clothColor: number) {
    const cloth = mute(clothColor, 1, 1);
    const faded = mute(clothColor, 0.6, 1.22);
    const deep = mute(clothColor, 0.6, 0.55);
    const body: BonePart<FloorModelBone>[] = [];
    const small: BonePart<FloorModelBone>[] = [];
    const add = (bone: FloorModelBone, shape: THREE.BufferGeometry, by: Paint, shine = 0) =>
        body.push({ bone, shape: finishShape(shape, by, shine) });

    /** Faded where the light of the shop window fell on it, and darker in every fold. */
    const coral: Paint = (_corner, normal) =>
        paint
            .copy(cloth)
            .lerp(faded, 0.55 * ramp(normal.y, 0.2, 0.95))
            .lerp(deep, 0.7 * ramp(normal.y, 0, -0.9));
    /** Plastic, which is pale where the light catches a crease of it, and lets the cloth through elsewhere. */
    const wrapped: Paint = (corner, normal, middle) => {
        const crease = Math.sin(middle.z * 19.3 + middle.x * 17.1 + middle.y * 31.7);
        return coral(corner, normal, middle).lerp(WRAP, 0.24 + 0.42 * ramp(crease, 0, 0.9));
    };

    // Its frame, a box that is open at the top, where the bed goes.
    add('frame', createCushion([0.44, 0.08, 0], [0.5, 0.1, 1.08], { soft: false }), plain(deep));
    add('frame', createCushion([0.86, 0.12, 0], [0.07, 0.13, 1.06], { soft: false }), coral);
    add('frame', createCushion([0.42, 0.19, 0], [0.4, 0.012, 1], { soft: false }), plain(INSIDE));
    // Arms like rolls of cloth, higher at the back.
    for (const side of [-1, 1]) {
        const arm = createLoft(
            [
                { at: [-0.1, 0.24, side * 1.13], size: [0.26, 0.15] },
                ...createCreases(3).map(([part, size], index) => ({
                    at: [0.4 + part * 0.42, 0.265 - 0.02 * index, side * 1.13] as const,
                    size: [0.275 * size, 0.165 * size] as const,
                })),
                { at: [0.86, 0.22, side * 1.13], size: [0.25, 0.16] },
                { at: [0.98, 0.21, side * 1.13], size: [0.2, 0.12] },
            ],
            { up: [0, 1, 0], angles: SOFT, start: 0.02, end: 0.02 },
        );
        add('frame', arm, wrapped);
    }
    // Its back, one cushion for each who could sit there. The middle one is the one that everybody tried.
    add('back', createCushion([-0.12, 0.17, 0], [0.1, 0.4, 1.2], { creases: 7 }), wrapped);
    for (const [z, sag] of [
        [-0.68, 0],
        [0, 0.07],
        [0.68, 0.01],
    ] as const)
        add(
            'back',
            createCushion([0.06, 0.2 - sag, z], [0.12, 0.25 - sag * 0.4, 0.32], { puff: 1.16 }),
            coral,
        );

    // The bed, as it lies when it is out: cloth and cushions below, where the seat is while it is in, and a
    // mattress on top, each stripe of which is a face of its own.
    const mattress: Paint = (corner, normal, middle) => {
        if (normal.y < 0.3) return plain(SHEET, 0.5)(corner, normal, middle);
        const isStriped = Math.floor((middle.z / STRIPES.width + 1) * STRIPES.pairs * 2) % 2 === 1;
        return paint
            .copy(isStriped ? STRIPE : SHEET)
            .lerp(STAIN, 0.4 * ramp(Math.abs(middle.z - 0.35), 0.3, 0.1));
    };
    for (const bone of ['near', 'middle', 'far'] as const)
        add(
            bone,
            createLoft(
                Array.from({ length: STRIPES.pairs * 4 + 1 }, (_, index) => ({
                    at: [PANEL / 2, 0.05, (index / (STRIPES.pairs * 2) - 1) * STRIPES.width],
                    size: [0.05 * Math.SQRT2, (PANEL / 2 - 0.01) * Math.SQRT2],
                })),
                { up: [0, 1, 0], angles: SQUARE, start: 0, end: 0 },
            ),
            mattress,
        );
    for (const [z, sag] of [
        [-0.64, 0],
        [0, 0.03],
        [0.64, 0],
    ] as const)
        add(
            'near',
            createCushion([PANEL / 2 - 0.02, -0.09 + sag, z], [0.42, 0.1, 0.31], { puff: 1.12 }),
            // Upside down, as that is how one sees it most of the time.
            (_corner, normal) =>
                paint
                    .copy(cloth)
                    .lerp(faded, 0.55 * ramp(normal.y, -0.2, -0.95))
                    .lerp(deep, 0.6 * ramp(normal.y, 0, 0.9)),
        );
    for (const bone of ['middle', 'far'] as const)
        for (const z of [-0.8, 0.8])
            add(
                bone,
                createCushion([PANEL - 0.12, -0.14, z], [0.025, 0.14, 0.025], { soft: false }),
                plain(STRIPE),
            );
    for (const z of [-0.46, 0.46])
        add(
            'far',
            createLoft(
                [
                    { at: [PANEL - 0.24, 0.15, z - 0.34], size: [0.05, 0.2] },
                    { at: [PANEL - 0.24, 0.17, z], size: [0.12, 0.25] },
                    { at: [PANEL - 0.24, 0.15, z + 0.34], size: [0.05, 0.2] },
                ],
                { up: [0, 1, 0], angles: SQUARE, start: 0, end: 0 },
            ),
            plain(PILLOW),
        );

    // The plastic hangs over its back and its arms in torn corners.
    const film: Paint = (_corner, normal, middle) =>
        paint
            .copy(WRAP)
            .multiplyScalar(0.72 + 0.3 * ramp(Math.sin(middle.z * 13 + middle.y * 9), -1, 1))
            .multiplyScalar(1 - 0.3 * ramp(normal.y, 0, -0.9));
    const hang = (bone: FloorModelBone, corners: readonly [Place, Place, Place]) => {
        // Seen from both sides.
        const [a, b, c] = corners;
        const shape = new THREE.BufferGeometry();
        shape.setAttribute(
            'position',
            new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3),
        );
        shape.computeVertexNormals();
        small.push({ bone, shape: finishShape(shape, film, 0.12) });
    };
    for (const side of [-1, 1]) {
        const out = side * 1.315;
        for (const [from, to, tip, low] of [
            [-0.12, 0.22, 0.02, -0.16],
            [0.18, 0.6, 0.44, -0.08],
            [0.56, 0.98, 0.84, -0.2],
        ] as const)
            hang('frame', [
                [from, 0.2, out],
                [to, 0.2, out],
                [tip, low, out + side * 0.05],
            ]);
    }
    for (const [from, to, tip, low] of [
        [-1.15, -0.5, -0.9, -0.36],
        [-0.55, 0.2, -0.1, -0.28],
        [0.15, 0.75, 0.55, -0.4],
        [0.7, 1.15, 1, -0.3],
    ] as const)
        hang('back', [
            [-0.25, 0.1, from],
            [-0.25, 0.1, to],
            [-0.31, low, tip],
        ]);

    // What it costs, or did.
    small.push({
        bone: 'tag',
        shape: finishShape(
            createLoft(
                [
                    { at: [0, 0, 0.02], size: [0.012, 0.012] },
                    { at: [0, -0.1, 0.05], size: [0.012, 0.012] },
                    { at: [0, -0.11, 0.05], size: [0.012, 0.1] },
                    { at: [0, -0.34, 0.06], size: [0.012, 0.1] },
                ],
                { up: [0, 0, 1], angles: SQUARE, start: 0, end: 0 },
            ),
            plain(CARD),
            0.15,
        ),
    });

    for (const name of SOFA_LEGS) {
        const isFront = name.startsWith('front');
        const lean = isFront ? 0.04 : -0.04;
        const shape = finishShape(
            createUpright(
                [
                    [-LEG - 0.02, lean, 0.045, 0.045, 0.045],
                    [-0.03, 0, 0.085, 0.085, 0.085],
                    [0.04, 0, 0.085, 0.085, 0.085],
                ],
                5,
                { start: 0, end: 0 },
            ),
            plain(WOOD),
        );
        body.push({ bone: name, shape: name.endsWith('Left') ? mirrorShape(shape) : shape });
    }
    return {
        body: joinParts(body, FLOOR_MODEL_BONES),
        small: joinParts(small, FLOOR_MODEL_BONES),
    };
}
