import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import {
    createBlade,
    createLoft,
    createUpright,
    mergeShapes,
    mute,
    placeShape,
    ramp,
} from '../loftShapes.ts';
import type { Three } from './boneSkin.ts';
import { paintPart } from './boneSkin.ts';

// The Unhugged, 3.3 high, facing +x on y = 0. Soft and heavy at the bottom, as a toy that was left
// out in the rain. It sat alone for so long that the harbour grew on its back.

export const UNHUGGED_FRAME = {
    height: 3.3,
    /** Where its body bends: its belly stays, and its chest leans. */
    waist: 0.9,
    chest: 1.9,
    neck: [0.18, 2.18, 0] as Three,
    /** Its eyes, brows, mouth and ears, from the neck. Those with two are at its right, +z. */
    eye: [0.79, 0.44, 0.36] as Three,
    brow: [0.72, 0.72, 0.36] as Three,
    mouth: [0.87, 0.1, 0] as Three,
    ear: [-0.02, 0.72, 0.66] as Three,
    shoulder: [0.05, 1.98, 0.8] as Three,
    foot: [0.15, 0.3, 0.6] as Three,
    /** Its arm, without its hand. */
    arm: 3,
    armJoints: 6,
} as const;

type Ring = readonly [y: number, x: number, front: number, back: number, side: number];
const BODY: readonly Ring[] = [
    [0.1, 0, 0.8, 0.85, 0.85],
    [0.36, 0.04, 1.08, 1.1, 1.14],
    [0.8, 0.06, 1.2, 1.18, 1.27],
    [1.25, 0.03, 1.1, 1.12, 1.19],
    [1.68, 0, 0.92, 1, 1.03],
    [2.05, 0, 0.72, 0.82, 0.86],
    [2.4, 0.08, 0.5, 0.55, 0.58],
];
const HEAD: readonly Ring[] = [
    [-0.24, 0.05, 0.5, 0.5, 0.56],
    [0.02, 0.1, 0.76, 0.66, 0.84],
    [0.3, 0.12, 0.8, 0.74, 0.92],
    [0.6, 0.08, 0.73, 0.7, 0.84],
    [0.88, 0, 0.52, 0.54, 0.6],
    [1.06, -0.05, 0.25, 0.28, 0.3],
];

const INK = 0x24101c;
const CREAM = 0xe2dac4;
const paint = new THREE.Color();
const plain =
    (color: THREE.Color, dark = 0.7): Paint =>
    (_corner, normal) =>
        paint.copy(color).multiplyScalar(dark + (1 - dark) * (0.5 + 0.5 * normal.y));

/**
 * Lays a shape on the outside of some rings, `sunk` into it. The shape lies in x and z with y as its
 * outside. `angle` goes from the front towards +z, and `spin` turns the shape there, 0 with its x up.
 */
function lay(
    shape: THREE.BufferGeometry,
    rings: readonly Ring[],
    height: number,
    angle: number,
    spin = 0,
    sunk = 0.02,
): THREE.BufferGeometry {
    const at = (y: number, turn: number) => {
        const after = Math.max(
            1,
            rings.findIndex(([top]) => top >= y),
        );
        const [one, other] = [rings[after - 1], rings[after]];
        if (!one || !other) throw new Error(`Nothing at ${y}`);
        const part = (y - one[0]) / (other[0] - one[0]);
        const [, x, front, back, side] = one.map(
            (value, index) => value + ((other[index] ?? value) - value) * part,
        ) as unknown as Ring;
        const cos = Math.cos(turn);
        return new THREE.Vector3(x + cos * (cos > 0 ? front : back), y, Math.sin(turn) * side);
    };
    const spot = at(height, angle);
    const up = at(height + 0.05, angle)
        .sub(at(height - 0.05, angle))
        .normalize();
    const around = at(height, angle + 0.05)
        .sub(at(height, angle - 0.05))
        .normalize();
    const out = new THREE.Vector3().crossVectors(up, around).negate().normalize();
    if (out.dot(new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))) < 0) out.negate();
    const ahead = up.clone().applyAxisAngle(out, spin);
    const side = new THREE.Vector3().crossVectors(ahead, out);
    const matrix = new THREE.Matrix4().makeBasis(ahead, out, side);
    return shape.applyMatrix4(matrix.setPosition(spot.addScaledVector(out, -sunk)));
}

/** A flat pebble, for eyes, pads and barnacles. */
const createPebble = (length: number, high: number, wide: number, sides = 7) =>
    createLoft(
        [
            { at: [0, -high * 0.3, 0], size: [length, wide] },
            { at: [0, high * 0.45, 0], size: [length * 0.82, wide * 0.82] },
        ],
        { up: [1, 0, 0], sides, start: 0, end: high * 0.55 },
    );

/** A flat heart, its point towards -x and its outside y. */
function createHeart(size: number, high: number): THREE.BufferGeometry {
    const outline = [
        [0.42, 0],
        [0.85, 0.32],
        [0.8, 0.72],
        [0.42, 0.95],
        [-0.05, 0.75],
        [-0.95, 0],
    ] as const;
    const around = [
        ...outline,
        ...outline
            .slice(1, -1)
            .map(([x, z]) => [x, -z] as const)
            .reverse(),
    ];
    const points: number[] = [];
    around.forEach(([x, z], index) => {
        const [nextX, nextZ] = around[(index + 1) % around.length] ?? [x, z];
        // Up to its middle, and down into whatever it lies on.
        points.push(0, high, 0, nextX * size, high * 0.3, nextZ * size);
        points.push(x * size, high * 0.3, z * size);
        points.push(x * size, high * 0.3, z * size, nextX * size, high * 0.3, nextZ * size);
        points.push(nextX * size, -high, nextZ * size);
        points.push(x * size, high * 0.3, z * size, nextX * size, -high, nextZ * size);
        points.push(x * size, -high, z * size);
    });
    // Every face looks up and away from its middle.
    for (let at = 0; at < points.length; at += 9) {
        const [a, b, c] = [0, 3, 6].map((of) => new THREE.Vector3().fromArray(points, at + of));
        if (!a || !b || !c) continue;
        const middle = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3);
        const normal = b.clone().sub(a).cross(c.clone().sub(a));
        if (normal.dot(middle.setY(high)) < 0) {
            c.toArray(points, at + 3);
            b.toArray(points, at + 6);
        }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    shape.computeVertexNormals();
    return shape;
}

/** Five arms around whatever it sits on. */
const createStarfish = (size: number) =>
    mergeShapes(
        Array.from({ length: 5 }, (_, index) => {
            const angle = (index / 5) * Math.PI * 2;
            const [x, z] = [Math.cos(angle) * size, Math.sin(angle) * size];
            return createLoft(
                [
                    { at: [0, 0.03, 0], size: [0.07, size * 0.36] },
                    { at: [x * 0.55, 0.02, z * 0.55], size: [0.055, size * 0.2] },
                ],
                { up: [0, 1, 0], sides: 4, end: size * 0.45 },
            );
        }),
    );

/** Every part of it. Those of one side are for +z, or for `side`. */
export function createUnhuggedShapes(hex: number) {
    const { arm, neck } = UNHUGGED_FRAME;
    const skin = mute(hex, 0.68, 1.02);
    const deep = mute(hex, 0.62, 0.58);
    const pale = mute(hex, 0.85, 1.45);
    const ink = new THREE.Color(INK);
    const weed = new THREE.Color(0x4a8054);
    const shell = new THREE.Color(0xa9a396);
    const cream = new THREE.Color(CREAM);
    const teal = new THREE.Color(0x4f8a8a);
    const tear = new THREE.Color(0xa6dcec);

    /** Pale at the front, and dark at the back and underneath, where the lamps don't reach. */
    const paintSkin =
        (top: number, belly: number): Paint =>
        (corner, normal) => {
            paint.copy(skin).lerp(deep, ramp(normal.x, 0.1, -0.9) * 0.6);
            paint.lerp(pale, ramp(normal.x, 0.45, 0.95) * belly);
            return paint.multiplyScalar(0.55 + 0.45 * ramp(corner.y, top - 1.5, top));
        };

    const worn = (side: number) => {
        // Rubbed pale by its own hands, as nobody else's ever were there.
        const pads: readonly (readonly [number, number, number, number])[] = [
            [0, 0, 0.2, 0.18],
            [0.3, -0.13, 0.12, 0.065],
            [0.34, 0.02, 0.13, 0.065],
            [0.28, 0.16, 0.12, 0.065],
            [0.02, -0.28, 0.1, 0.06],
        ];
        return pads.map(([x, z, length, wide]) =>
            paintPart(
                lay(
                    placeShape(createPebble(length, 0.05, wide, 6), [x, 0, z * side]),
                    BODY,
                    1.32,
                    side * 1.95,
                    -side * 1.15,
                    0.015,
                ),
                plain(pale, 0.85),
            ),
        );
    };
    const strands = Array.from({ length: 15 }, (_, index) => {
        // Over its shoulders and down its back, longer in the middle.
        const angle = Math.PI + (index - 7) * 0.19;
        const long = 0.62 + 0.4 * Math.cos((index - 7) * 0.2) + 0.16 * (index % 3);
        const blade = createBlade(
            [0.1, 0, 0],
            [-long, 0.05, 0.05 * ((index % 2) * 2 - 1)],
            0.13,
            [0, 1, 0],
        );
        return paintPart(lay(blade, BODY, 1.98 - 0.12 * (index % 2), angle, 0, -0.02), (corner) =>
            paint
                .copy(weed)
                .multiplyScalar(0.7 + 0.4 * ramp(corner.y, 0.9, 2) + 0.12 * (index % 2)),
        );
    });
    const barnacles = (
        [
            [1.2, 2.5, 0.13],
            [1.02, 2.68, 0.1],
            [1.3, 2.75, 0.08],
            [0.75, -2.3, 0.14],
            [0.95, -2.12, 0.09],
            [0.6, 2.2, 0.1],
        ] as const
    ).map(([y, angle, size]) => {
        const cup = createLoft(
            [
                { at: [0, 0, 0], size: [size, size] },
                { at: [0, size * 0.9, 0], size: [size * 0.55, size * 0.55] },
            ],
            { up: [1, 0, 0], sides: 6, end: -size * 0.4 },
        );
        return paintPart(lay(cup, BODY, y, angle), (corner, normal) =>
            paint.copy(shell).multiplyScalar(normal.y < -0.5 ? 0.5 : 0.75 + corner.y * 0.1),
        );
    });
    const heart = [
        paintPart(
            lay(createHeart(0.27, 0.07), BODY, 1.62, -0.2, 0.12),
            plain(new THREE.Color(hex)),
            {
                steady: 0.15,
                beating: 1.5,
            },
        ),
        // It put the plaster on by itself.
        ...[0.75, -0.75].map((spin) =>
            paintPart(
                lay(createPebble(0.2, 0.05, 0.05, 4), BODY, 1.62, -0.2, spin, -0.055),
                plain(cream, 0.85),
            ),
        ),
    ];
    const body = [
        paintPart(createUpright(BODY, 12, { start: 0, end: 0 }), paintSkin(1.6, 0.6)),
        ...worn(1),
        ...worn(-1),
        ...strands,
        ...barnacles,
        ...heart,
        // The only one that ever hugged it. It has no idea.
        paintPart(
            lay(createStarfish(0.34), BODY, 1.75, Math.PI - 0.45, 0.4, -0.05),
            plain(new THREE.Color(0xe0a040), 0.75),
        ),
    ];

    const cheeks = [1, -1].map((side) =>
        paintPart(
            lay(createPebble(0.1, 0.03, 0.15, 7), HEAD, 0.2, side * 0.74),
            plain(mute(hex, 0.95, 1.15), 0.85),
        ),
    );
    const hair = [-0.5, 0.15, 0.75, 2.3, 2.9, 3.5, 4.1].map((angle, index) => {
        const long = 0.3 + 0.12 * (index % 3) + (angle > 2 ? 0.28 : 0);
        return paintPart(
            lay(
                createBlade([0.2, 0.02, 0], [-long, 0.16, 0], 0.14, [0, 1, 0]),
                HEAD,
                0.97,
                angle,
                0,
                -0.05,
            ),
            (_corner, normal) => paint.copy(weed).multiplyScalar(0.8 + 0.3 * normal.y),
        );
    });
    const head = mergeShapes([
        paintPart(createUpright(HEAD, 12, { start: 0, end: 0.04 }), paintSkin(0.5, 0.75)),
        ...cheeks,
        ...hair,
    ]);

    /** Turned to face up and out, as its head is round there. */
    const face = (shape: THREE.BufferGeometry, side: number, at: Three = [0, 0, 0]) =>
        placeShape(placeShape(shape, at), [0, 0, 0], [0, -side * 0.42, -Math.PI / 2 + 0.22]);
    const eye = (side: number) =>
        mergeShapes([
            paintPart(face(createPebble(0.235, 0.12, 0.185, 9), side), plain(ink, 0.8)),
            paintPart(
                face(createPebble(0.075, 0.05, 0.065, 6), side, [-0.09, 0.09, -0.05]),
                plain(new THREE.Color(0xffffff), 0.9),
                { steady: 0.7 },
            ),
            paintPart(
                face(createPebble(0.035, 0.04, 0.035, 5), side, [0.07, 0.085, 0.07]),
                plain(new THREE.Color(0xffffff), 0.9),
                { steady: 0.6 },
            ),
            // Always about to cry.
            paintPart(
                face(createPebble(0.05, 0.07, 0.15, 6), side, [0.2, 0.03, 0]),
                plain(tear, 0.8),
                { steady: 0.3 },
            ),
        ]);
    const brow = (side: number) =>
        paintPart(
            createLoft(
                [
                    { at: [0.05, 0.05, -side * 0.18], size: [0.055, 0.05] },
                    { at: [0.06, 0, 0], size: [0.06, 0.055] },
                    { at: [-0.05, -0.1, side * 0.19], size: [0.035, 0.035] },
                ],
                { sides: 5, start: 0.03, end: 0.05 },
            ),
            plain(deep, 0.8),
        );
    const frown = paintPart(
        createLoft(
            [-1, -0.45, 0.45, 1].map((part) => ({
                at: [-0.05 * part * part, 0.02 - 0.1 * part * part, part * 0.2] as Three,
                size: [0.032, 0.035] as const,
            })),
            { sides: 5, start: 0.02, end: 0.02 },
        ),
        plain(ink),
    );
    const wail = mergeShapes([
        paintPart(face(createPebble(0.25, 0.08, 0.27, 9), 0), plain(ink)),
        paintPart(face(createPebble(0.09, 0.05, 0.16, 7), 0, [0.12, 0.06, 0]), plain(skin)),
    ]);
    const ear = (side: number) =>
        mergeShapes([
            paintPart(
                createLoft(
                    [
                        { at: [0, 0, 0], size: [0.07, 0.12] },
                        { at: [-0.02, 0.02, side * 0.3], size: [0.08, 0.2] },
                        { at: [-0.05, 0, side * 0.62], size: [0.07, 0.23] },
                        { at: [-0.06, -0.03, side * 0.82], size: [0.05, 0.13] },
                    ],
                    { sides: 6, start: 0, end: 0.06 },
                ),
                (_corner, normal) => paint.copy(skin).lerp(deep, normal.y > 0.3 ? 0.35 : 0.6),
            ),
            // Its ticket for the hug zone. The queue moved on without it.
            ...(side > 0
                ? []
                : [
                      paintPart(
                          placeShape(
                              createPebble(0.2, 0.03, 0.13, 4),
                              [0.06, 0.1, side * 0.62],
                              [0, 0.5, 0],
                          ),
                          plain(cream, 0.85),
                          { steady: 0.12 },
                      ),
                      paintPart(
                          placeShape(
                              createHeart(0.06, 0.02),
                              [0.06, 0.13, side * 0.62],
                              [0, 0.5, 0],
                          ),
                          plain(new THREE.Color(hex)),
                      ),
                  ]),
        ]);

    // From its shoulder along x: thin at the elbow, and heavier towards the hand.
    const thickness = [0.4, 0.35, 0.29, 0.25, 0.225, 0.22, 0.23, 0.255, 0.27, 0.25, 0.2];
    const limb = paintPart(
        createLoft(
            thickness.map((size, index) => ({
                at: [(index / (thickness.length - 1)) * arm, 0, 0] as Three,
                size: [size, size] as const,
            })),
            { sides: 8, start: 0.1, end: 0.05 },
        ),
        (corner, normal) =>
            paint
                .copy(skin)
                .lerp(deep, 0.3 + 0.35 * ramp(corner.x, arm * 0.3, arm))
                .multiplyScalar(0.8 + 0.2 * normal.y),
    );
    // From its wrist along x, its palm down.
    const hand = (side: number) => {
        const finger = (from: Three, to: Three, thick: number) =>
            createLoft(
                [
                    { at: from, size: [thick * 0.9, thick * 0.95] },
                    { at: to, size: [thick, thick * 1.1] },
                ],
                { sides: 6, end: thick * 0.7 },
            );
        return mergeShapes([
            paintPart(
                mergeShapes([
                    createLoft(
                        [
                            { at: [-0.08, 0, 0], size: [0.18, 0.2] },
                            { at: [0.2, 0.02, 0], size: [0.2, 0.34] },
                            { at: [0.44, 0, 0], size: [0.16, 0.33] },
                        ],
                        { sides: 8, start: 0.04, end: 0.06 },
                    ),
                    finger([0.38, 0, -0.24], [0.76, -0.04, -0.34], 0.115),
                    finger([0.42, 0, 0], [0.86, -0.04, 0], 0.125),
                    finger([0.38, 0, 0.24], [0.76, -0.04, 0.34], 0.115),
                    finger([0.1, -0.02, -side * 0.22], [0.34, -0.06, -side * 0.56], 0.11),
                ]),
                (corner, normal) =>
                    paint
                        .copy(deep)
                        .lerp(skin, 0.45)
                        .multiplyScalar(0.85 + 0.25 * ramp(corner.x, 0.3, 0.8) + 0.1 * normal.y),
            ),
            paintPart(
                placeShape(createPebble(0.17, 0.05, 0.2, 7), [0.24, -0.17, 0], [Math.PI, 0, 0]),
                plain(pale, 0.9),
            ),
        ]);
    };
    /** The one thing that was ever around it. Along x, as the arm is. */
    const lifeRing = mergeShapes(
        Array.from({ length: 12 }, (_, index) => {
            const at = (part: number) => {
                const angle = (part / 12) * Math.PI * 2;
                return {
                    at: [0, Math.cos(angle) * 0.44, Math.sin(angle) * 0.44] as Three,
                    size: [0.13, 0.15] as const,
                };
            };
            const isBand = index % 3 === 0;
            return paintPart(
                createLoft([at(index), at(index + 1.02)], { up: [1, 0, 0], sides: 5 }),
                plain(isBand ? teal : cream, 0.65),
            );
        }),
    );
    const foot = paintPart(
        createLoft(
            [
                { at: [-0.35, -0.08, 0], size: [0.2, 0.26], below: 0.2 },
                { at: [0.2, -0.06, 0], size: [0.28, 0.38], below: 0.24 },
                { at: [0.7, -0.1, 0], size: [0.24, 0.38], below: 0.2 },
                { at: [0.92, -0.16, 0], size: [0.13, 0.24], below: 0.13 },
            ],
            { sides: 8, start: 0.04, end: 0.04 },
        ),
        (_corner, normal) => paint.copy(deep).lerp(skin, 0.3 + 0.4 * Math.max(0, normal.y)),
    );
    const drop = () =>
        paintPart(
            createLoft(
                [
                    { at: [0, -0.03, 0], size: [0.1, 0.1] },
                    { at: [0, 0.05, 0], size: [0.07, 0.07] },
                ],
                { up: [1, 0, 0], sides: 5, start: 0.07, end: 0.14 },
            ),
            plain(tear, 0.85),
            { steady: 0.55 },
        );
    return { neck, body, head, eye, brow, frown, wail, ear, limb, hand, lifeRing, foot, drop };
}
