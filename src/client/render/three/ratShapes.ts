import * as THREE from 'three/webgpu';
import type { RatModel } from '../renderer.ts';
import type { Paint } from './loftShapes.ts';
import {
    createBlade,
    createLoft,
    mergeShapes,
    mute,
    paintShape,
    placeShape,
    ramp,
} from './loftShapes.ts';

type Three = readonly [number, number, number];

// A rat one unit long from its nose to its rump, along x, standing on y = 0. `ratModel.ts` scales it
// to its length. Muted colours: the Bloom's own glow brings the rest, see docs/artDirection.md.

/** Where its parts are fixed, as `ratModel.ts` moves them. */
export const RAT_FRAME = {
    neck: [0.13, 0.235, 0] as Three,
    rump: [-0.49, 0.2, 0] as Three,
    /** Front left and right, then hind left and right. */
    legs: [
        { at: [0.06, 0.15, -0.085] as Three, isHind: false },
        { at: [0.06, 0.15, 0.085] as Three, isHind: false },
        { at: [-0.35, 0.17, -0.115] as Three, isHind: true },
        { at: [-0.35, 0.17, 0.115] as Three, isHind: true },
    ],
    /** How far the soles are below the hips. */
    soles: { front: 0.152, hind: 0.171 },
    /** Where the growth on its back starts, at its shoulders. */
    shoulders: 0.05,
    /** Where it sits when it rears up, at the back of its haunches. */
    haunch: -0.47,
    /** The length of each of the three parts of its tail. */
    tailPart: 0.3,
} as const;

/** Which side its overgrown eye is on: its left. */
const OVERGROWN = -1;

/** Every rigid part of a rat, each in the space of the group that moves it, painted. */
export interface RatShapes {
    torso: THREE.BufferGeometry;
    /** From its neck forward along x. */
    head: THREE.BufferGeometry;
    /** In the space of each leg's hip, down to the ground. Front then hind. */
    frontLeg: THREE.BufferGeometry;
    hindLeg: THREE.BufferGeometry;
    /** Each part from its root back along -x, from the rump to the tip. */
    tail: readonly THREE.BufferGeometry[];
    /** Around `growthAt`, in the middle of its back, where it is fixed. */
    growth: THREE.BufferGeometry;
    growthAt: Three;
}

/**
 * The body, from the rump to the neck: along x, with the top, the bottom and the width of each ring.
 * A long low back that rises to the haunches, a full belly, and narrow shoulders.
 */
const BODY_RINGS = [
    [-0.5, 0.25, 0.15, 0.07],
    [-0.45, 0.315, 0.095, 0.135],
    [-0.34, 0.35, 0.07, 0.17],
    [-0.2, 0.345, 0.07, 0.17],
    [-0.06, 0.325, 0.095, 0.145],
    [0.05, 0.3, 0.125, 0.115],
    [0.15, 0.28, 0.165, 0.085],
] as const;
/** How far the spine stands out above the rings. */
const RIDGE = 0.12;

const PINK = 0xb88a80;
const DARK = 0x1c1816;
const GROWTH = 0x58945a;
const NODULE = 0xd2ffd0;
const nodule = new THREE.Color(NODULE);

/** Reused by every painter, which hands it back before the next call. */
const paint = new THREE.Color();

/**
 * How brightly each corner glows in the Bloom's colour, as the `shine` attribute that the rat's
 * material adds to its light. Every part has one, so that they can be joined.
 */
function shineShape(
    shape: THREE.BufferGeometry,
    shine: number | ((corner: THREE.Vector3) => number),
): THREE.BufferGeometry {
    const position = shape.getAttribute('position');
    const values = new Float32Array(position.count);
    const corner = new THREE.Vector3();
    for (let index = 0; index < position.count; index++)
        values[index] =
            typeof shine === 'number' ? shine : shine(corner.fromBufferAttribute(position, index));
    shape.setAttribute('shine', new THREE.BufferAttribute(values, 1));
    return shape;
}

const painted = (shape: THREE.BufferGeometry, by: Paint, vary?: number, shine = 0) =>
    shineShape(paintShape(shape, by, vary), shine);

/** A small faceted lump, such as a nodule or an eye. */
function createLump(at: Three, radius: number, sides = 5): THREE.BufferGeometry {
    const [x, y, z] = at;
    return createLoft(
        [
            { at: [x - radius * 0.5, y, z], size: [radius, radius] },
            { at: [x + radius * 0.5, y, z], size: [radius, radius] },
        ],
        { sides, start: radius * 0.6, end: radius * 0.6 },
    );
}

/** The top of its back, along x, at the middle. */
function getBackHeight(x: number): number {
    const after = BODY_RINGS.findIndex(([at]) => at >= x);
    const [one, other] = [BODY_RINGS[Math.max(0, after - 1)], BODY_RINGS[Math.max(0, after)]];
    if (!one || !other) return BODY_RINGS[BODY_RINGS.length - 1]?.[1] ?? 0;
    const part = one === other ? 0 : (x - one[0]) / (other[0] - one[0]);
    const high = one[1] + (other[1] - one[1]) * part;
    const low = one[2] + (other[2] - one[2]) * part;
    return high + (high - low) * 0.45 * RIDGE;
}

/** Glowing lumps of the Bloom, and their shine. */
const nodules = (spots: readonly (readonly [...Three, number])[]) =>
    spots.map(([x, y, z, radius]) =>
        painted(
            createLump([x, y, z], radius),
            (_corner, normal) => paint.setHex(NODULE).multiplyScalar(0.75 + 0.25 * normal.y),
            0.05,
            1,
        ),
    );

const built = new Map<string, RatShapes>();

/**
 * A rat's shapes, built once for each strain, since building them takes a while. Each body gets
 * copies, so it can let go of them as it likes.
 */
export function getRatShapes(model: RatModel): RatShapes {
    const key = `${model.fur} ${model.growth} ${model.growthKind}`;
    const shapes = built.get(key) ?? createRatShapes(model);
    built.set(key, shapes);
    return shapes;
}

function createRatShapes({ fur: furColor, growth, growthKind }: RatModel): RatShapes {
    const fur = mute(furColor, 0.8, 1);
    const furDark = mute(furColor, 0.8, 0.62);
    // Its back is what players see, on floors that are dark.
    const furPale = mute(furColor, 0.85, 1.3);
    const belly = mute(furColor, 0.5, 1.35);
    const pink = mute(PINK, 0.7, 1);
    const moss = mute(GROWTH, 0.8, 1);
    /** How far back the growth reaches, from its shoulders, and the middle of it. */
    const { shoulders } = RAT_FRAME;
    const growthEnd = shoulders - growth * 0.55;
    const middleX = (shoulders + growthEnd) / 2;
    const growthAt: Three = [middleX, getBackHeight(middleX), 0];

    // The body, in one loft, with few rings and sides, so that its faces catch the light as planes.
    const around = [0, 55, 110, 160, 200, 250, 305].map((degrees) => (degrees * Math.PI) / 180);
    const body = createLoft(
        BODY_RINGS.map(([x, high, low, side]) => {
            const middle = low + (high - low) * 0.55;
            return {
                at: [x, middle, 0] as Three,
                size: [high - middle, side],
                below: middle - low,
            };
        }),
        { angles: around, pinch: 0.2, ridge: RIDGE, start: 0.03, end: 0.02 },
    );
    const paintBody: Paint = (corner, normal) => {
        paint.copy(fur).lerp(furPale, ramp(normal.y, 0.3, 0.9) * 0.85);
        paint.lerp(belly, ramp(normal.y, -0.1, -0.6));
        // Where the Bloom has taken its fur, from its shoulders back.
        const taken = ramp(corner.x, growthEnd - 0.08, growthEnd + 0.04) * ramp(corner.x, 0.2, 0.1);
        paint.lerp(moss, taken * ramp(normal.y, 0.3, 0.8) * 0.8);
        // Shadow underneath, and where the legs come out.
        let shade = 1 - 0.35 * ramp(normal.y, -0.1, -0.9);
        for (const { at } of RAT_FRAME.legs) {
            const near = ramp(Math.hypot(corner.x - at[0], corner.z - at[2]), 0.14, 0.04);
            shade -= 0.3 * near * ramp(corner.y, 0.16, 0.09);
        }
        return paint.multiplyScalar(Math.max(0.35, shade));
    };
    // A few nodules where the growth is thickest, on top of the body.
    const lumps = Array.from({ length: Math.round(1 + growth * 3) }, (_, index) => {
        const x = shoulders - (index + 0.6) * ((growth * 0.55) / (1 + growth * 3));
        const side = index % 2 === 0 ? 1 : -1;
        return [x, getBackHeight(x) - 0.012, side * 0.065, 0.022 + 0.008 * (index % 2)] as const;
    });
    const torso = mergeShapes([shineShape(paintShape(body, paintBody), 0), ...nodules(lumps)]);

    // The head: a pointed snout that slopes down to a pink nose, round ears, a black eye and one
    // that the Bloom has grown over.
    const skull = createLoft(
        (
            [
                [-0.03, 0, 0.08, 0.075, 0.08],
                [0.06, -0.005, 0.085, 0.07, 0.09],
                [0.15, -0.025, 0.06, 0.05, 0.06],
                [0.24, -0.045, 0.035, 0.03, 0.032],
                [0.31, -0.06, 0.018, 0.016, 0.018],
            ] as const
        ).map(([x, y, top, below, side]) => ({ at: [x, y, 0] as Three, size: [top, side], below })),
        { sides: 7, pinch: 0.15, start: 0.02, end: 0.025 },
    );
    const paintSkull: Paint = (corner, normal, middle) => {
        if (middle.x > 0.3) return paint.copy(pink).multiplyScalar(0.9 + 0.2 * normal.y);
        paint.copy(fur).lerp(belly, ramp(normal.y, -0.2, -0.7) * 0.8);
        paint.lerp(furPale, ramp(normal.y, 0.4, 0.95) * 0.7);
        return paint.multiplyScalar(1 - 0.25 * ramp(corner.x, 0.02, -0.03));
    };
    const ears = [-1, 1].map((side) =>
        placeShape(
            createLoft(
                [
                    { at: [0, 0, -0.006], size: [0.045, 0.04] },
                    { at: [0, 0, 0.006], size: [0.045, 0.04] },
                ],
                { up: [0, 1, 0], sides: 6, start: 0, end: 0 },
            ),
            [0.02, 0.085, side * 0.065],
            [side * -0.5, side * 0.6, 0],
        ),
    );
    const paintEar: Paint = (_corner, normal) =>
        ramp(normal.x, 0.2, 0.6) > 0.5 ? paint.copy(pink) : paint.copy(furDark);
    const eye = createLump([0.15, 0.018, -OVERGROWN * 0.052], 0.014);
    const overgrowth = nodules([
        [0.14, 0.02, OVERGROWN * 0.058, 0.026],
        [0.1, 0.045, OVERGROWN * 0.06, 0.02],
        [0.17, 0.0, OVERGROWN * 0.05, 0.016],
    ]);
    const sprouts = [
        createBlade([0.11, 0.05, OVERGROWN * 0.06], [0.06, 0.13, OVERGROWN * 0.1], 0.03, [0, 0, 1]),
        createBlade(
            [0.14, 0.04, OVERGROWN * 0.06],
            [0.14, 0.11, OVERGROWN * 0.12],
            0.025,
            [1, 0, 0],
        ),
    ];
    const head = mergeShapes([
        painted(skull, paintSkull),
        ...ears.map((ear) => painted(ear, paintEar)),
        painted(eye, () => paint.setHex(DARK), 0.02),
        ...overgrowth,
        ...sprouts.map((sprout) =>
            shineShape(
                paintShape(sprout, (_corner, normal) =>
                    paint.copy(moss).multiplyScalar(0.8 + 0.4 * Math.abs(normal.y)),
                ),
                (corner) => 0.25 * ramp(corner.y, 0.06, 0.12),
            ),
        ),
    ]);

    // Short legs with pink feet: the front ones straight down, the hind ones bent at the hock, with
    // long feet.
    const paintLeg: Paint = (corner, normal, middle) => {
        if (middle.y < -0.12 && (middle.y < -0.135 || middle.x > 0.02)) {
            return paint.copy(pink).multiplyScalar(0.85 + 0.2 * normal.y);
        }
        return paint.copy(fur).multiplyScalar(0.85 - 0.2 * ramp(corner.y, -0.02, 0.04));
    };
    const frontLeg = painted(
        mergeShapes([
            createLoft(
                [
                    { at: [0, 0.03, 0], size: [0.04, 0.035] },
                    { at: [0.005, -0.08, 0], size: [0.028, 0.025] },
                    { at: [0.01, -0.13, 0], size: [0.02, 0.018] },
                ],
                { up: [1, 0, 0], sides: 5, start: 0, end: 0.01 },
            ),
            createLoft(
                [
                    { at: [0, -0.14, 0], size: [0.012, 0.022] },
                    { at: [0.05, -0.143, 0], size: [0.008, 0.02] },
                ],
                { sides: 4, start: 0.01, end: 0.015 },
            ),
        ]),
        paintLeg,
    );
    const hindLeg = painted(
        mergeShapes([
            createLoft(
                [
                    { at: [0.01, 0.04, 0], size: [0.07, 0.05] },
                    { at: [0.03, -0.07, 0], size: [0.04, 0.032] },
                    { at: [-0.03, -0.13, 0], size: [0.022, 0.02] },
                ],
                { up: [1, 0, 0], sides: 5, start: 0, end: 0.012 },
            ),
            createLoft(
                [
                    { at: [-0.035, -0.158, 0], size: [0.012, 0.024] },
                    { at: [0.07, -0.162, 0], size: [0.009, 0.02] },
                ],
                { sides: 4, start: 0.01, end: 0.02 },
            ),
        ]),
        paintLeg,
    );

    // A long bare tail in three parts, ringed with faint scales.
    const { tailPart } = RAT_FRAME;
    const tail = [0, 1, 2].map((part) => {
        const thick = (along: number) => 0.035 * (1 - (part + along) / 3.3);
        return painted(
            createLoft(
                [0, 0.5, 1].map((along) => ({
                    at: [-along * tailPart, 0, 0] as Three,
                    size: [thick(along), thick(along)] as const,
                })),
                { sides: 5, start: 0, ...(part === 2 ? { end: 0.03 } : { end: 0 }) },
            ),
            (_corner, normal) => paint.copy(pink).multiplyScalar(0.75 + 0.25 * normal.y),
            0.06,
        );
    });

    const along = spreadAlongBack(growth, growthAt);
    const growthShape =
        growthKind === 'quills' ? createQuills(along, moss) : createFronds(along, moss);
    return { torso, head, frontLeg, hindLeg, tail, growth: growthShape, growthAt };
}

type Along = (count: number) => { x: number; y: number; side: number; along: number }[];

/**
 * Where along its back each of so many pieces of growth sits, as seen from `at`, from its shoulders
 * back, and to which side.
 */
const spreadAlongBack =
    (growth: number, at: Three): Along =>
    (count) =>
        Array.from({ length: count }, (_, index) => {
            const along = (index + 0.5) / count;
            const x = RAT_FRAME.shoulders - along * growth * 0.55;
            const side = index % 2 === 0 ? 1 : -1;
            return { x: x - at[0], y: getBackHeight(x) - at[1], side, along };
        });

/** Soft green fronds along its spine, swept back, with glowing tips. */
function createFronds(spread: Along, moss: THREE.Color): THREE.BufferGeometry {
    const fronds = spread(9).map(({ x, y, side, along }) => {
        // Arching out to either side, their faces to the sky, so that they read from above.
        const size = 0.8 + 0.5 * Math.sin(along * Math.PI);
        const from: Three = [x, y - 0.01, side * 0.02];
        const to: Three = [x - 0.06 * size, y + 0.08 * size, side * 0.11 * size];
        return shineShape(
            paintShape(createBlade(from, to, 0.05, [0.2, 1, -side * 0.7]), (corner, normal) =>
                paint
                    .copy(moss)
                    .multiplyScalar(0.75 + 0.35 * Math.abs(normal.y))
                    .lerp(nodule, 0.4 * ramp(corner.y, y + 0.03, y + 0.08)),
            ),
            (corner) => 0.35 * ramp(corner.y, y + 0.04, y + 0.08 * size),
        );
    });
    return mergeShapes(fronds);
}

/** Spines that the growth hardened into, lying back along its spine, pale at the tips. */
function createQuills(spread: Along, moss: THREE.Color): THREE.BufferGeometry {
    const bone = mute(0xd8d0b0, 0.6, 0.9);
    const quills = spread(18).flatMap(({ x, y, side, along }, index) => {
        const length = 0.16 + 0.1 * Math.sin(along * Math.PI) + 0.03 * (index % 3);
        const aside = side * (0.02 + 0.05 * ((index * 7) % 3));
        const base = new THREE.Vector3(x, y - 0.01, aside);
        const way = new THREE.Vector3(-0.85, 0.42, aside * 2.5).normalize();
        const spine = createLoft(
            [
                { at: base.toArray(), size: [0.014, 0.014] },
                {
                    at: base
                        .clone()
                        .addScaledVector(way, length * 0.35)
                        .toArray(),
                    size: [0.01, 0.01],
                },
            ],
            { up: [0, 1, 0], sides: 4, start: 0, end: length * 0.65 },
        );
        return [
            shineShape(
                paintShape(spine, (corner) =>
                    paint
                        .copy(moss)
                        .lerp(bone, ramp(corner.distanceTo(base), length * 0.3, length * 0.8)),
                ),
                (corner) => 0.3 * ramp(corner.distanceTo(base), length * 0.7, length),
            ),
            ...(index % 4 === 1 ? nodules([[base.x + 0.01, base.y + 0.008, base.z, 0.018]]) : []),
        ];
    });
    return mergeShapes(quills);
}
