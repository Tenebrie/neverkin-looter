import * as THREE from 'three/webgpu';
import type { EyeColors, EyeCut } from './eyes.ts';
import { KIND_EYES } from './eyes.ts';
import type { Paint } from './loftShapes.ts';
import {
    createBlade,
    createKnob,
    createLoft,
    createUpright,
    mergeShapes,
    paintShape,
    placeShape,
    ramp,
} from './loftShapes.ts';
import type { PersonBuild } from './personBuild.ts';
import type { Garment } from './personShapes.ts';

// What makes one dryad look unlike another: the build of the upper body, the antlers and the leaves.

type Three = readonly [number, number, number];

/** Where the hair grows from, on the head. */
export const HAIR_ROOT = [-0.12, 0.02, 0] as const;
/** How far the hair is turned while standing still. Running takes it further back. */
export const HANGING = 0.55;

/** What grows on a dryad. */
interface Foliage {
    leaf: THREE.Color;
    leafDark: THREE.Color;
    bark: THREE.Color;
    /** Of buds and young leaves. */
    tip: THREE.Color;
    cream: THREE.Color;
}

/** What the deer's fur looks like. */
export interface Coat {
    fur: THREE.Color;
    /** Along the spine, and down the legs. */
    dark: THREE.Color;
    /** Underneath, and inside the legs. */
    under: THREE.Color;
    rump: THREE.Color;
    /** From just above the hooves up, one band over the other, if they differ from the rest. */
    socks?: readonly THREE.Color[];
    isSpotted: boolean;
}

/** An animal through and through, with a neck and a head where the others are people. */
export interface Beast {
    coat: Coat;
    /** Where its neck grows out of its body, and the neck, both from the waist that the others have. */
    breast: () => THREE.BufferGeometry;
    neck: () => THREE.BufferGeometry;
    /** From where the head sits on the neck, which is at `headAt`. */
    head: () => THREE.BufferGeometry;
    headAt: Three;
    tail: () => THREE.BufferGeometry;
}

/** What someone on a deer's legs is made of. */
export interface Hide {
    coat: Coat;
    skin: THREE.Color;
    /** The bodice and the bracers that they have on under everything else, and their antlers. */
    bark: THREE.Color;
    /** Of the antlers' buds. */
    tip: THREE.Color;
}

interface AnyLook {
    build: PersonBuild;
    /** What swings, from `HAIR_ROOT`, painted. */
    hair: (foliage: Foliage) => THREE.BufferGeometry[];
}

export interface AntleredLook extends AnyLook {
    /** Unless they are a dryad. */
    hide?: Hide;
    eyes: { cut: EyeCut; colors: EyeColors; brow: THREE.Color };
    /** Their own clothes, wherever they wear nothing else. */
    clothes?: readonly Garment[];
    /** What grows close to the head: a cap of leaves, a beard. From the middle of the head, painted. */
    crown: (foliage: Foliage) => THREE.BufferGeometry[];
    /** The same for what no hat can hide, with whatever blooms on it. */
    antlers: (foliage: Foliage) => THREE.BufferGeometry[];
    beast?: undefined;
}

export type DryadLook = AntleredLook | (AnyLook & { beast: Beast });

/** Reused by every painter, which hands it back before the next call. */
const paint = new THREE.Color();

/** Darker than the hair, so the face and the antlers stand out under the light. */
const paintCap =
    ({ leaf, leafDark }: Foliage): Paint =>
    (corner, normal) =>
        paint
            .copy(leafDark)
            .lerp(leaf, ramp(normal.y, -0.6, 0.6))
            .multiplyScalar(0.7 - 0.2 * ramp(corner.y, -0.02, -0.14));

const createCap = (foliage: Foliage) =>
    paintShape(
        createUpright(
            [
                [-0.14, -0.11, 0.04, 0.08, 0.12],
                [-0.05, -0.07, 0.07, 0.13, 0.165],
                // Behind the forehead here and in front of it above, which makes the hairline.
                [0.06, -0.035, 0.1, 0.165, 0.176],
                [0.1, -0.032, 0.178, 0.163, 0.172],
                [0.14, -0.03, 0.15, 0.15, 0.155],
                [0.19, -0.03, 0.1, 0.11, 0.11],
            ],
            10,
            // Open below, where the head is.
            { end: 0.035 },
        ),
        paintCap(foliage),
        0.08,
    );

/** A part of an antler: the points it goes through, and how thick it is where it starts. */
type Branch = readonly [points: readonly Three[], thick: number];

/** Branches that get thinner towards their ends, each with a bud. */
const createBranches = (branches: readonly Branch[], { bark, tip }: Foliage) =>
    branches.flatMap(([points, thick]) => {
        const [before, last] = points.slice(-2).map((point) => new THREE.Vector3(...point));
        if (!before || !last) throw new Error('A branch needs two points');
        const bud = last.clone().addScaledVector(last.clone().sub(before).normalize(), 0.07);
        const twig = createLoft(
            points.map((at, index) => {
                const size = thick * (1 - (0.45 * index) / (points.length - 1));
                return { at, size: [size, size] as const };
            }),
            // Open where it grows out of the head or another branch.
            { up: [0, 0, 1], sides: 4, end: 0.01 },
        );
        return [
            paintShape(twig, (_corner, normal) =>
                paint.copy(bark).multiplyScalar(0.85 + 0.25 * normal.y),
            ),
            paintShape(
                createBlade(last.toArray(), bud.toArray(), 0.03, [0, 0, 1]),
                (_corner, normal) => paint.copy(tip).multiplyScalar(0.85 + 0.25 * normal.y),
            ),
        ];
    });

/** Tapered locks of leaves, each at a place to the side and this long, that flick up at the ends. */
export function createLocks(
    locks: readonly (readonly [z: number, length: number])[],
    { leaf, leafDark, tip }: Foliage,
    wide = 1,
): THREE.BufferGeometry {
    const swept = new THREE.Vector3(-0.746, -0.666, 0);
    const curl = new THREE.Vector3(-0.08, 0.1, 0);
    const shapes = locks.map(([z, length]) => {
        const root = new THREE.Vector3(0.05, -0.01 + Math.abs(z) * 0.2, z);
        const along = (part: number) =>
            root
                .clone()
                .addScaledVector(swept, length * part)
                .addScaledVector(curl, part ** 3 * length)
                .add(new THREE.Vector3(0, 0, z * part * 0.6))
                .toArray();
        return createLoft(
            [
                { at: along(0), size: [0.035, 0.075 * wide] },
                { at: along(0.3), size: [0.04, 0.08 * wide] },
                { at: along(0.65), size: [0.03, 0.055 * wide] },
            ],
            { up: [-0.6, 0.8, 0], sides: 4, end: length * 0.35 },
        );
    });
    return paintShape(
        mergeShapes(shapes),
        (corner, normal) =>
            paint
                .copy(leafDark)
                .lerp(leaf, ramp(normal.y, -0.5, 0.7))
                .lerp(tip, ramp(corner.x, -0.25, -0.5) * 0.25)
                .multiplyScalar(1 - 0.3 * ramp(corner.x, -0.05, 0.05)),
        0.08,
    );
}

/** One broad leaf, lighter towards its point. `shade` darkens all of it. */
function createLeaf(
    from: Three,
    to: Three,
    width: number,
    flat: Three,
    { leaf, leafDark, tip }: Foliage,
    shade = 1,
): THREE.BufferGeometry {
    const [start, end] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const length = start.distanceTo(end);
    return paintShape(
        // As `createBlade`, but open where it grows from, which another leaf always covers.
        createLoft(
            [
                { at: from, size: [width * 0.12, width * 0.4] },
                { at: start.clone().lerp(end, 0.35).toArray(), size: [width * 0.2, width * 1.15] },
            ],
            // A ridge along the top, and flat below.
            { up: flat, sides: 3, end: length * 0.65 },
        ),
        (corner, normal) =>
            paint
                .copy(leafDark)
                .lerp(leaf, ramp(normal.y, -0.6, 0.6))
                .lerp(tip, 0.3 * ramp(corner.distanceTo(start) / length, 0.5, 1))
                .multiplyScalar(shade),
        0.12,
    );
}

/** Those of a deer are like a person's, and only their colour isn't, as large and dark ones were creepy (the user). */
export const DOE_EYES: EyeCut = { ...KIND_EYES, around: 0.45, y: 0 };
/** Those of a stag are narrower. */
export const STAG_EYES: EyeCut = {
    ...DOE_EYES,
    ...{ half: 0.028, top: 0.022, bottom: 0.019, iris: 0.0195 },
    lid: { inner: 0.92, outer: 0.76 },
};
/** Deep green, as bright ones stare. */
export const FAWN_COLORS: EyeColors = {
    dark: new THREE.Color(0x17100e),
    iris: new THREE.Color(0x3c6a1c),
    lid: new THREE.Color(0x94694f),
};

const LEAF_BROW = new THREE.Color(0x35561f);

/** Leaves from a parting down to both temples, so that hair has no edge like that of a cap. */
const createFringe = (foliage: Foliage) =>
    [-1, 1].flatMap((side) =>
        (
            [
                { from: [0.09, 0.19, 0.0], to: [0.155, 0.088, 0.06], wide: 0.036, shade: 1 },
                { from: [0.08, 0.18, 0.03], to: [0.135, 0.068, 0.118], wide: 0.042, shade: 0.9 },
                { from: [0.05, 0.17, 0.07], to: [0.085, 0.03, 0.165], wide: 0.046, shade: 1 },
            ] as const
        ).map(({ from, to, wide, shade }) =>
            createLeaf(
                [from[0], from[1], side * from[2]],
                [to[0], to[1], side * to[2]],
                wide,
                [1, 0.6, side * 0.6],
                foliage,
                shade,
            ),
        ),
    );

/** One lock in front of each ear. */
const createEarLocks = (foliage: Foliage) =>
    [-1, 1].map((side) =>
        createLeaf(
            [0.045, 0.06, side * 0.15],
            [0.075, -0.2, side * 0.165],
            0.036,
            [0.5, 0, side],
            foliage,
            0.85,
        ),
    );

/** Twig antlers, and long locks of leaves swept back. */
export const HER_LOOK: AntleredLook = {
    eyes: { cut: DOE_EYES, colors: FAWN_COLORS, brow: LEAF_BROW },
    build: { size: 1, shoulders: 1, waist: 1, hips: 1, belly: 1 },
    crown: (foliage) => [createCap(foliage), ...createFringe(foliage), ...createEarLocks(foliage)],
    antlers: (foliage) =>
        [-1, 1].map((side) =>
            placeShape(
                mergeShapes(
                    createBranches(
                        [
                            [
                                [
                                    [0, 0, 0],
                                    [0.012, 0.2, 0],
                                    [0, 0.4, 0],
                                ],
                                0.03,
                            ],
                            [
                                [
                                    [0.01, 0.15, 0],
                                    [0.08, 0.22, 0],
                                    [0.15, 0.27, 0],
                                ],
                                0.018,
                            ],
                            [
                                [
                                    [0, 0.29, 0],
                                    [-0.05, 0.34, 0],
                                    [-0.09, 0.4, 0],
                                ],
                                0.015,
                            ],
                        ],
                        foliage,
                    ),
                ),
                [-0.02, 0.16, side * 0.08],
                [side * 0.45, 0, 0.25],
            ),
        ),
    hair: (foliage) => [
        createLocks(
            [
                [0, 0.62],
                [-0.09, 0.54],
                [0.09, 0.54],
                [-0.16, 0.42],
                [0.16, 0.42],
            ],
            foliage,
        ),
    ],
};

/** The wide antlers of a stag, a short mane, and a beard of leaves that comes to a point. */
export const HIS_LOOK: AntleredLook = {
    eyes: { cut: STAG_EYES, colors: FAWN_COLORS, brow: LEAF_BROW },
    build: { size: 1, shoulders: 1.2, waist: 1.08, hips: 1, belly: 0.98 },
    antlers: (foliage) =>
        [-1, 1].flatMap((side) =>
            createBranches(
                (
                    [
                        [
                            [
                                [0, 0, 0],
                                [-0.08, 0.1, 0.13],
                                [-0.1, 0.26, 0.25],
                                [-0.02, 0.44, 0.29],
                            ],
                            0.046,
                        ],
                        [
                            [
                                [-0.03, 0.05, 0.05],
                                [0.08, 0.08, 0.1],
                                [0.16, 0.17, 0.11],
                            ],
                            0.03,
                        ],
                        [
                            [
                                [-0.09, 0.18, 0.19],
                                [0.02, 0.24, 0.25],
                                [0.09, 0.34, 0.26],
                            ],
                            0.028,
                        ],
                        [
                            [
                                [-0.09, 0.28, 0.25],
                                [-0.15, 0.36, 0.33],
                                [-0.16, 0.45, 0.39],
                            ],
                            0.027,
                        ],
                    ] as const
                ).map(([points, thick]) => [
                    points.map(([x, y, z]) => [x - 0.02, y + 0.15, side * (z + 0.08)] as const),
                    thick,
                ]),
                foliage,
            ),
        ),
    crown(foliage) {
        // In rows, each over the one behind it, close to the head and lifting at the points.
        const mane = (
            [
                { from: [0.08, 0.175], to: [-0.08, 0.255], wide: 0.12 },
                { from: [-0.01, 0.21], to: [-0.21, 0.205], wide: 0.13 },
                { from: [-0.075, 0.2], to: [-0.285, 0.08], wide: 0.14 },
                { from: [-0.165, 0.145], to: [-0.27, -0.05], wide: 0.12 },
                { from: [-0.185, 0.055], to: [-0.25, -0.17], wide: 0.115 },
            ] as const
        ).flatMap(({ from, to, wide }, row) =>
            [-1, -0.5, 0, 0.5, 1].map((part) => {
                const low = part * part * 0.065;
                return createLeaf(
                    [from[0] - Math.abs(part) * 0.03, from[1] - low, part * wide],
                    [to[0], to[1] - low * 1.6 + (row % 2) * 0.01, part * wide * 1.35],
                    0.056,
                    [0.35 - row * 0.4, 1, part * 0.8],
                    foliage,
                    0.95,
                );
            }),
        );
        // From in front of the ears down to the chin, the longest in the middle.
        const beard = [-3, -2, -1, 0, 1, 2, 3].flatMap((step) => {
            const around = step * 0.42;
            const [ahead, aside] = [Math.cos(around), Math.sin(around)];
            const long = 0.2 - Math.abs(step) * 0.035;
            const top = -0.085 + Math.abs(step) * 0.018;
            return [
                createLeaf(
                    [0.02 + ahead * 0.115, top, aside * 0.122],
                    [0.045 + ahead * 0.075, top - long, aside * 0.07],
                    0.044,
                    [ahead, 0.2, aside],
                    foliage,
                    0.75 + (Math.abs(step) % 2) * 0.14,
                ),
            ];
        });
        const lip = [-1, 1].map((side) =>
            createLeaf(
                [0.142, -0.078, side * 0.004],
                [0.1, -0.12, side * 0.105],
                0.024,
                [1, 0.4, 0],
                foliage,
                0.9,
            ),
        );
        return [createCap(foliage), ...createFringe(foliage), ...mane, ...beard, ...lip];
    },
    hair: (foliage) => [
        createLocks(
            [
                [0, 0.34],
                [-0.09, 0.3],
                [0.09, 0.3],
                [-0.15, 0.24],
                [0.15, 0.24],
            ],
            foliage,
            0.9,
        ),
    ],
};

/** A small open flower that looks along `out`. */
function createBlossom(at: Three, out: Three, size: number, { cream, tip }: Foliage) {
    const [spot, ahead] = [new THREE.Vector3(...at), new THREE.Vector3(...out).normalize()];
    const reach = (far: number) => spot.clone().addScaledVector(ahead, far).toArray();
    const up: Three = Math.abs(ahead.y) > 0.8 ? [1, 0, 0] : [0, 1, 0];
    return [
        paintShape(
            createLoft(
                [
                    { at: reach(0), size: [size * 0.35, size * 0.35] },
                    { at: reach(size * 0.55), size: [size, size] },
                ],
                { up, sides: 5, start: 0, end: -size * 0.35 },
            ),
            () => paint.copy(cream).multiplyScalar(1.1),
            0.08,
        ),
        paintShape(createKnob(reach(size * 0.4), size * 0.25, size * 0.25, 4), () =>
            paint.copy(tip),
        ),
    ];
}

/** Antlers that grew towards each other until they were a wreath, in bloom, over a bell of broad leaves. */
export const THEIR_LOOK: AntleredLook = {
    eyes: { cut: DOE_EYES, colors: FAWN_COLORS, brow: LEAF_BROW },
    build: { size: 1, shoulders: 1.05, waist: 0.98, hips: 1, belly: 0.94 },
    antlers(foliage) {
        const place = ([x, y, z]: Three, side: number) => [x - 0.03, y + 0.15, side * z] as const;
        const antlers = [-1, 1].flatMap((side) =>
            createBranches(
                (
                    [
                        [
                            [
                                [0, 0, 0.09],
                                [-0.02, 0.1, 0.2],
                                [-0.03, 0.24, 0.235],
                                [-0.04, 0.37, 0.17],
                                [-0.045, 0.43, side > 0 ? 0.05 : 0.07],
                            ],
                            0.038,
                        ],
                        [
                            [
                                [-0.02, 0.13, 0.21],
                                [0.0, 0.2, 0.3],
                                [0.0, 0.27, 0.33],
                            ],
                            0.016,
                        ],
                        [
                            [
                                [-0.035, 0.31, 0.21],
                                [-0.06, 0.4, 0.25],
                                [-0.07, 0.47, 0.25],
                            ],
                            0.015,
                        ],
                    ] as const
                ).map(([points, thick]) => [points.map((point) => place(point, side)), thick]),
                foliage,
            ),
        );
        const blossoms = (
            [
                [[0.0, 0.08, 0.2], [0.8, 0.2, 0.6], 0.042],
                [[0, 0.2, 0.245], [1, 0.3, 0.2], 0.034],
                [[-0.02, 0.33, 0.2], [0.7, 0.6, 0.3], 0.045],
                [[-0.03, 0.42, 0.07], [0.7, 0.8, 0], 0.044],
                [[-0.06, 0.25, 0.23], [-1, 0.4, 0.3], 0.04],
            ] as const
        ).flatMap(([at, [x, y, z], size], index) =>
            [-1, 1].flatMap((side) =>
                // Not the same on both sides.
                (index + side) % 3 === 0
                    ? []
                    : createBlossom(place(at, side), [x, y, side * z], size, foliage),
            ),
        );
        return [...antlers, ...blossoms];
    },
    crown(foliage) {
        // Blossoms behind an ear, fallen from the wreath.
        const fallen = [
            createBlossom([-0.05, 0.075, 0.205], [-0.1, 0.5, 1], 0.045, foliage),
            createBlossom([-0.12, 0.03, 0.205], [-0.4, 0.3, 1], 0.034, foliage),
        ].flat();
        return [
            createCap(foliage),
            ...createFringe(foliage),
            ...fallen,
            ...createBell(foliage, false),
        ];
    },
    hair: (foliage) =>
        // It is laid out as it hangs, and turned back to where it swings from.
        createBell(foliage, true).map((leaf) =>
            leaf.translate(-HAIR_ROOT[0], -HAIR_ROOT[1], 0).rotateZ(-HANGING),
        ),
};

/** Broad leaves in rows, each over the next, as an artichoke has them. The lowest at the back swing. */
function createBell(foliage: Foliage, isLoose: boolean): THREE.BufferGeometry[] {
    const rows = [
        { y: 0.21, out: 0.02, to: { y: 0.1, out: 0.19 }, count: 7, reach: 2.4, width: 0.075 },
        { y: 0.17, out: 0.06, to: { y: -0.01, out: 0.225 }, count: 6, reach: 1.7, width: 0.105 },
        { y: 0.07, out: 0.15, to: { y: -0.15, out: 0.265 }, count: 7, reach: 1.7, width: 0.098 },
        { y: -0.02, out: 0.15, to: { y: -0.32, out: 0.265 }, count: 6, reach: 1.35, width: 0.095 },
    ];
    return rows.flatMap(({ y, out, to, count, reach, width }, row) => {
        if ((row === 3) !== isLoose) return [];
        return Array.from({ length: count }, (_, index) => {
            const around = Math.PI + (index / (count - 1) - 0.5) * 2 * reach;
            const [ahead, aside] = [Math.cos(around), Math.sin(around)];
            const at = (far: number, height: number) =>
                [-0.04 + ahead * far * 0.92, height, aside * far] as const;
            return createLeaf(
                at(out, y),
                at(to.out, to.y + (index % 2) * 0.02),
                width,
                [ahead, 0.5, aside],
                foliage,
                1.05 - row * 0.1,
            );
        });
    });
}
