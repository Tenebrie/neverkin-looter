import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createBlade, createLoft, mirrorShape, mute, ramp } from '../loftShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { createLump, finishShape, joinParts } from './dockRig.ts';
import type { Place } from './monsterShapes.ts';

// A shopping trolley 1.3 units tall, its basket towards +x and its handle behind, standing on y = 0. Where its frame
// was it has grown four legs, thin and bent like those of a dog, each still on its caster. The Bloom has found
// the basket, where nobody has put anything in years.

export const STRAY_LEGS = ['frontRight', 'frontLeft', 'hindRight', 'hindLeft'] as const;
type Leg = (typeof STRAY_LEGS)[number];
export type StrayBone = 'basket' | 'growth' | 'flap' | Leg | `${Leg}Knee` | `${Leg}Wheel`;

export const STRAY_HEIGHT = 1.3;

/** How long a leg is above the knee and below it, and how large its wheel is. */
export const STRAY_LEG = { thigh: 0.34, shin: 0.3, wheel: 0.085 };

const HIP = { front: 0.3, hind: -0.32, side: 0.2 };
const leg = (x: number, z: number): BoneSpot<StrayBone> => ({
    at: [x, -0.02, z],
    parent: 'basket',
});
const knee = (parent: Leg): BoneSpot<StrayBone> => ({ at: [0, -STRAY_LEG.thigh, 0], parent });
const wheel = (parent: `${Leg}Knee`): BoneSpot<StrayBone> => ({
    at: [0, -STRAY_LEG.shin, 0],
    parent,
});

export const STRAY_BONES: Record<StrayBone, BoneSpot<StrayBone>> = {
    basket: { at: [0, 0.68, 0] },
    growth: { at: [0.06, 0.06, 0], parent: 'basket' },
    flap: { at: [-0.44, 0.42, 0], parent: 'basket' },
    frontRight: leg(HIP.front, HIP.side),
    frontRightKnee: knee('frontRight'),
    frontRightWheel: wheel('frontRightKnee'),
    frontLeft: leg(HIP.front, -HIP.side),
    frontLeftKnee: knee('frontLeft'),
    frontLeftWheel: wheel('frontLeftKnee'),
    hindRight: leg(HIP.hind, HIP.side),
    hindRightKnee: knee('hindRight'),
    hindRightWheel: wheel('hindRightKnee'),
    hindLeft: leg(HIP.hind, -HIP.side),
    hindLeftKnee: knee('hindLeft'),
    hindLeftWheel: wheel('hindLeftKnee'),
};

const paint = new THREE.Color();
const STEEL = mute(0xb9c0c4, 0.6, 1.05);
const RUST = mute(0x8e5a3c, 0.8, 1);
const FRAME = mute(0x7d868c, 0.6, 1);
const PLASTIC = mute(0x8e2f36, 0.85, 1);
const RUBBER = new THREE.Color(0x1b1b1e);

const steel: Paint = (corner, normal) =>
    paint
        .copy(STEEL)
        .lerp(RUST, 0.5 * ramp(corner.y, 0.12, -0.05))
        .multiplyScalar(1 - 0.35 * ramp(normal.y, 0.1, -0.9));
const plain =
    (color: THREE.Color, dark = 0.3): Paint =>
    (_corner, normal) =>
        paint.copy(color).multiplyScalar(1 - dark * ramp(normal.y, 0.1, -0.9));

/** A straight bar, or a bent one through more than two points. */
function createBar(points: readonly Place[], thick: number, sides = 3): THREE.BufferGeometry {
    const [a = [0, 0, 0], b = [0, 0, 0]] = [points[0], points[points.length - 1]];
    const isUpright = Math.abs(b[1] - a[1]) > Math.hypot(b[0] - a[0], b[2] - a[2]);
    return createLoft(
        points.map((at) => ({ at, size: [thick, thick] })),
        { up: isUpright ? [1, 0, 0] : [0, 1, 0], sides },
    );
}

/** The corners of the basket at a height, from 0 at its floor to 1 at its rim, which rises towards the handle. */
const cornerAt = (part: number, x: 0 | 1, side: -1 | 1): Place => {
    const far = x === 1 ? 0.48 + 0.2 * part : -0.4 - 0.12 * part;
    const top = x === 1 ? 0.44 : 0.6;
    return [far, top * part, side * (0.25 + 0.15 * part)];
};
const between = (a: Place, b: Place, part: number): Place => [
    a[0] + (b[0] - a[0]) * part,
    a[1] + (b[1] - a[1]) * part,
    a[2] + (b[2] - a[2]) * part,
];

/** Its wires, thicker than those of a real one, or else they vanish from where one sees it. */
function createWires(): THREE.BufferGeometry[] {
    const bars: THREE.BufferGeometry[] = [];
    for (const [index, part] of [0, 0.34, 0.67, 1].entries()) {
        const thick = index === 3 ? 0.03 : index === 0 ? 0.024 : 0.014;
        const ring = [
            cornerAt(part, 1, 1),
            cornerAt(part, 1, -1),
            cornerAt(part, 0, -1),
            cornerAt(part, 0, 1),
        ];
        for (const [corner, from] of ring.entries())
            bars.push(createBar([from, ring[(corner + 1) % 4] ?? from], thick, 4));
    }
    const wall = (from: [0 | 1, -1 | 1], to: [0 | 1, -1 | 1], count: number) => {
        for (let index = 0; index <= count; index++) {
            const at = (part: number) =>
                between(cornerAt(part, ...from), cornerAt(part, ...to), index / count);
            bars.push(createBar([at(0), at(1)], index % count === 0 ? 0.022 : 0.013));
        }
    };
    wall([0, 1], [1, 1], 8);
    wall([0, -1], [1, -1], 8);
    wall([1, -1], [1, 1], 4);
    wall([0, -1], [0, 1], 4);
    for (const z of [-0.12, 0, 0.12])
        bars.push(
            createBar(
                [
                    [-0.4, 0, z],
                    [0.48, 0, z],
                ],
                0.014,
            ),
        );
    return bars;
}

/** A small block, a little narrower at its ends, along z or along x. */
const createBlock = ([x, y, z]: Place, [long, high, wide]: Place): THREE.BufferGeometry =>
    createLoft(
        [
            { at: [x, y, z - wide], size: [high * 0.8, long * 0.8] },
            { at: [x, y, z - wide * 0.6], size: [high, long] },
            { at: [x, y, z + wide * 0.6], size: [high, long] },
            { at: [x, y, z + wide], size: [high * 0.8, long * 0.8] },
        ],
        { up: [0, 1, 0], angles: [0.78, 2.36, 3.92, 5.5], start: 0, end: 0 },
    );

const cache = new Map<number, { body: THREE.BufferGeometry; small: THREE.BufferGeometry }>();

/** Its shapes, built once for each colour of what grows in it. `small` is too small to cast a shadow. */
export function getStrayShapes(growth: number) {
    const shapes = cache.get(growth) ?? createStrayShapes(growth);
    cache.set(growth, shapes);
    return shapes;
}

function createStrayShapes(growth: number) {
    const body: BonePart<StrayBone>[] = [];
    const small: BonePart<StrayBone>[] = [];
    const add = (
        list: BonePart<StrayBone>[],
        bone: StrayBone,
        shape: THREE.BufferGeometry,
        by: Paint,
        shine = 0,
    ) => list.push({ bone, shape: finishShape(shape, by, shine) });

    for (const bar of createWires()) add(body, 'basket', bar, steel);
    // The frame under it, from which its legs grow.
    for (const z of [-1, 1])
        add(
            body,
            'basket',
            createBar(
                [
                    [0.4, -0.05, z * HIP.side],
                    [-0.42, -0.05, z * HIP.side],
                ],
                0.036,
                4,
            ),
            plain(FRAME),
        );
    // Up from the back of the basket to the handle, which nobody holds any more.
    for (const side of [-1, 1] as const) {
        add(
            body,
            'basket',
            createBar(
                [cornerAt(1, 0, side), [-0.62, 0.66, side * 0.4], [-0.74, 0.7, side * 0.4]],
                0.03,
                4,
            ),
            steel,
        );
        add(
            body,
            'basket',
            createBlock([-0.74, 0.7, side * 0.38], [0.075, 0.07, 0.09]),
            plain(PLASTIC),
        );
        // The corners it bumps into things with.
        add(
            body,
            'basket',
            createBlock([0.69, 0.42, side * 0.36], [0.07, 0.065, 0.085]),
            plain(PLASTIC),
        );
    }
    add(body, 'basket', createBlock([-0.74, 0.7, 0], [0.042, 0.042, 0.34]), plain(PLASTIC));
    // Where a child would sit.
    add(body, 'flap', createBlock([0, -0.09, 0], [0.014, 0.1, 0.17]), plain(PLASTIC));

    // What grows in it: moss at the bottom, and shoots that look over the rim.
    const green = mute(growth, 0.9, 0.62);
    const light = mute(growth, 1, 1);
    for (const [x, z, size] of [
        [0.3, 0.08, 0.17],
        [0.08, -0.09, 0.19],
        [-0.18, 0.06, 0.18],
        [0.42, -0.1, 0.12],
        [-0.32, -0.08, 0.13],
    ] as const)
        add(
            small,
            'growth',
            createLump([x, 0.03, z], size, 6),
            (corner, normal) =>
                paint
                    .copy(green)
                    .lerp(light, 0.4 * ramp(corner.y, 0, 0.16))
                    .multiplyScalar(0.75 + 0.35 * ramp(normal.y, -0.3, 1)),
            0.12,
        );
    for (const [x, z, height, lean, turn] of [
        [0.32, 0.12, 0.56, 0.16, 0.4],
        [0.18, -0.12, 0.7, 0.1, 2.2],
        [0.02, 0.1, 0.6, 0.18, 1.5],
        [-0.12, -0.08, 0.78, 0.12, 3.6],
        [-0.24, 0.08, 0.5, 0.16, 4.4],
        [0.4, -0.04, 0.42, 0.14, 5.6],
        [0.08, 0, 0.86, 0.06, 0.9],
    ] as const) {
        const tip: Place = [x + Math.cos(turn) * lean, height, z + Math.sin(turn) * lean];
        add(
            small,
            'growth',
            createBlade([x, 0.05, z], tip, 0.055, [Math.sin(turn), 0, -Math.cos(turn)]),
            (corner) => paint.copy(green).lerp(light, ramp(corner.y, 0.1, height * 0.7)),
            0.45,
        );
        // A leaf half way up.
        const from: Place = [
            x + Math.cos(turn) * lean * 0.5,
            height * 0.55,
            z + Math.sin(turn) * lean * 0.5,
        ];
        add(
            small,
            'growth',
            createBlade(
                from,
                [from[0] - Math.cos(turn) * 0.13, from[1] + 0.1, from[2] - Math.sin(turn) * 0.13],
                0.05,
                [0, 1, 0.2],
            ),
            () => paint.copy(light),
            0.45,
        );
    }

    // Its legs, of the same tube as its frame, and the casters that it won't part with.
    const { thigh, shin, wheel: round } = STRAY_LEG;
    for (const name of STRAY_LEGS) {
        const side = name.endsWith('Left') ? mirrorShape : (shape: THREE.BufferGeometry) => shape;
        const put = (bone: StrayBone, shape: THREE.BufferGeometry, by: Paint) =>
            body.push({ bone, shape: side(finishShape(shape, by)) });
        put(name, createLump([0, 0, 0], 0.062, 5), plain(FRAME));
        put(
            name,
            createBar(
                [
                    [0, 0, 0],
                    [0, -thigh, 0],
                ],
                0.036,
                5,
            ),
            plain(STEEL),
        );
        put(`${name}Knee`, createLump([0, 0, 0], 0.056, 5), plain(FRAME));
        put(
            `${name}Knee`,
            createBar(
                [
                    [0, 0, 0],
                    [0, -shin + 0.05, 0],
                ],
                0.03,
                5,
            ),
            plain(STEEL),
        );
        // A fork over the wheel, and the wheel, which is a flat drum on its side.
        put(`${name}Wheel`, createBlock([0, 0.055, 0], [0.05, 0.05, 0.062]), plain(RUBBER));
        put(
            `${name}Wheel`,
            createLoft(
                [
                    { at: [0, 0, -0.042], size: [round, round] },
                    { at: [0, 0, 0.042], size: [round, round] },
                ],
                { up: [0, 1, 0], sides: 8, start: 0.004, end: 0.004 },
            ),
            (_corner, _normal, middle) => paint.copy(Math.abs(middle.z) > 0.04 ? FRAME : RUBBER),
        );
    }
    return { body: joinParts(body, STRAY_BONES), small: joinParts(small, STRAY_BONES) };
}
