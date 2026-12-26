import * as THREE from 'three/webgpu';
import type { HatName } from '../renderer.ts';
import type { BuildWorn } from './builtWorn.ts';
import { buildPainted } from './builtWorn.ts';
import {
    color,
    createBand,
    createBlock,
    createTube,
    darken,
    LEATHER,
    paintPlain,
    SQUARE,
} from './garments/garmentShapes.ts';
import type { Paint } from './loftShapes.ts';
import {
    createLoft,
    createUpright,
    mergeShapes,
    mute,
    paintShape,
    placeShape,
    ramp,
} from './loftShapes.ts';

// Hats, made for a head of 0.3 around that looks along x. They hang on the anchor of the head, which is
// where a brim goes: above the brow, with the middle of the head about 0.2 below. Each body scales
// them to its own head.

type Three = readonly [number, number, number];

/** Reused by every painter, which hands it back before the next call. */
const paint = new THREE.Color();
const PANE = color(0x5fa8a4);

/**
 * Wide-brimmed, patched and bent at the tip. Made for a head of 0.3 around, with the brim at the
 * anchor, and scaled to whoever wears it.
 */
const pointedHat: BuildWorn = ({ color }, createMaterial) => {
    const [felt, dark] = [mute(color, 0.62, 1.1), mute(color, 0.6, 0.7)];
    const [ribbon, patch] = [new THREE.Color(0xa8803e), new THREE.Color(0x7a4a5c)];
    const paint = new THREE.Color();
    const brim = createUpright(
        [
            // All around the same middle, or else the rings would tilt.
            [-0.03, 0, 0.62, 0.6, 0.62],
            [0.015, 0, 0.64, 0.62, 0.64],
            [0.045, 0, 0.33, 0.33, 0.33],
        ],
        13,
        { start: -0.06, end: 0 },
    );
    const crown = createLoft(
        [
            { at: [0, 0.03, 0], size: [0.32, 0.32] },
            { at: [-0.01, 0.17, 0.005], size: [0.265, 0.27] },
            { at: [-0.03, 0.33, 0.01], size: [0.2, 0.205] },
            { at: [-0.09, 0.48, 0.03], size: [0.145, 0.15] },
            { at: [-0.2, 0.58, 0.07], size: [0.1, 0.105] },
            { at: [-0.33, 0.58, 0.12], size: [0.06, 0.062] },
        ],
        { up: [1, 0, 0], sides: 9, start: 0, end: 0.13 },
    );
    const band = createUpright(
        [
            [0.045, 0, 0.332, 0.332, 0.332],
            [0.135, -0.008, 0.298, 0.298, 0.302],
        ],
        9,
        { start: 0, end: 0 },
    );
    const mend = placeShape(
        createLoft(
            [
                { at: [0, 0, 0], size: [0.085, 0.075] },
                { at: [0.025, 0, 0], size: [0.08, 0.07] },
            ],
            { angles: [0.7, 2.4, 3.9, 5.4], start: 0, end: 0 },
        ),
        [0.12, 0.27, 0.195],
        [0, -1.02, 0.36],
    );
    const paintFelt: Paint = (corner, normal) =>
        paint
            .copy(dark)
            .lerp(felt, ramp(normal.y, -0.5, 0.7))
            // Darker where the crown meets the brim.
            .multiplyScalar(
                1 -
                    0.35 *
                        ramp(Math.hypot(corner.x, corner.z), 0.5, 0.34) *
                        ramp(corner.y, 0.12, 0.05),
            );
    const plain =
        (tone: THREE.Color): Paint =>
        (_corner, normal) =>
            paint.copy(tone).multiplyScalar(0.85 + 0.2 * normal.y);
    const material = createMaterial(0xffffff);
    material.vertexColors = true;
    const shape = mergeShapes([
        paintShape(brim, paintFelt, 0.06),
        paintShape(crown, paintFelt, 0.07),
        paintShape(band, plain(ribbon)),
        paintShape(mend, plain(patch)),
    ]);
    const object = new THREE.Group();
    object.add(new THREE.Mesh(shape, material));
    return { object, materials: [material] };
};

/** A band of cloth around the head, with a rod wound in copper that has a spark at its tip. */
const headband: BuildWorn = ({ color: hex, trim = 0xa05a34 }, createMaterial) => {
    const [cloth, copper] = [color(hex), color(trim)];
    // Over the head, from one ear to the other. The middle of the head is below the anchor.
    const arch = paintShape(
        createLoft(
            Array.from({ length: 9 }, (_, index) => {
                const around = (index / 8) * Math.PI;
                return {
                    at: [0.03, Math.sin(around) * 0.385 - 0.19, Math.cos(around) * 0.325] as const,
                    size: [0.085, 0.03] as const,
                };
            }),
            { up: [1, 0, 0], sides: 6, start: 0.02, end: 0.02 },
        ),
        paintPlain(cloth),
    );
    const coil = [0.42, 0.52, 0.62, 0.72].map((y) =>
        createBand(y, 0.05, [0.045, 0.045, 0.045], copper, 6),
    );
    const bulb = createTube(
        [
            [0.86, 0, 0.03, 0.03, 0.03],
            [0.92, 0, 0.065, 0.065, 0.065],
            [0.98, 0, 0.04, 0.04, 0.04],
        ],
        7,
        paintPlain(color(0xd8f0ff), 0),
        { start: 0.01, end: 0.02 },
    );
    return buildPainted(
        createMaterial,
        [
            arch,
            createTube(
                [
                    [0.17, 0.03, 0.08, 0.08, 0.08],
                    [0.28, 0.02, 0.055, 0.055, 0.055],
                    [0.38, 0, 0.022, 0.022, 0.022],
                    [0.87, 0, 0.018, 0.018, 0.018],
                ],
                6,
                paintPlain(color(0x4a4a50)),
            ),
            ...coil,
        ],
        [bulb],
    );
};

/** A circlet of moss, with mushrooms for its points. */
const crown: BuildWorn = ({ color: hex, trim = 0xc4b49a }, createMaterial) => {
    const [moss, cap] = [color(hex), color(trim)];
    const mushrooms = Array.from({ length: 9 }, (_, index) => {
        const around = (index / 9) * Math.PI * 2;
        // The tallest at the front.
        const tall = 0.13 + 0.14 * ((1 + Math.cos(around)) / 2) + (index % 2) * 0.04;
        const at = [Math.cos(around) * 0.31, 0.04, Math.sin(around) * 0.31] as const;
        const size = 0.075 + (index % 3) * 0.015;
        return mergeShapes([
            createTube(
                [
                    [0, 0, 0.022, 0.022, 0.022],
                    [tall, 0, 0.017, 0.017, 0.017],
                ],
                5,
                paintPlain(darken(cap, 1.15)),
            ),
            createTube(
                [
                    [tall - 0.015, 0, size, size, size],
                    [tall + 0.03, 0, size * 0.7, size * 0.7, size * 0.7],
                ],
                7,
                paintPlain(index % 2 ? cap : darken(cap, 0.65), 0.6),
                { start: -0.02, end: 0.03 },
            ),
        ]).translate(...at);
    });
    const spores = [0.6, 2.2, 3.9, 5.3].map((around) =>
        createBlock(
            [Math.cos(around) * 0.3, 0.12, Math.sin(around) * 0.34],
            [0.022, 0.022, 0.022],
            color(0xa8f0b0),
            [0.6, around, 0.4],
        ),
    );
    return buildPainted(
        createMaterial,
        [
            createTube(
                [
                    [-0.03, 0, 0.32, 0.33, 0.325],
                    [0.02, 0, 0.355, 0.365, 0.36],
                    [0.08, 0, 0.32, 0.33, 0.325],
                ],
                11,
                paintPlain(moss),
            ),
            ...mushrooms,
        ],
        spores,
    );
};

/** A thin ring around y, `thick` across and `tall` high. */
const createHoop = (radius: number, thick: number, tall: number, one: THREE.Color, count = 24) =>
    paintShape(
        createLoft(
            Array.from({ length: count + 1 }, (_, index) => {
                const around = (index / count) * Math.PI * 2;
                return {
                    at: [Math.cos(around) * radius, 0, Math.sin(around) * radius] as const,
                    size: [tall, thick] as const,
                };
            }),
            { angles: SQUARE },
        ),
        paintPlain(one),
    );

/** A faceted ball. */
const createBall = (at: Three, radius: number, one: THREE.Color, sides = 7) =>
    createTube(
        [
            [-radius * 0.7, 0, radius * 0.7, radius * 0.7, radius * 0.7],
            [0, 0, radius, radius, radius],
            [radius * 0.7, 0, radius * 0.7, radius * 0.7, radius * 0.7],
        ],
        sides,
        paintPlain(one),
        { start: radius * 0.3, end: radius * 0.3 },
    ).translate(...at);

/** A round plate that looks along x, `thick` deep, a little narrower at the front. */
const createDisc = (radius: number, thick: number, one: THREE.Color, sides = 10) =>
    paintShape(
        createLoft(
            [
                { at: [0, 0, 0], size: [radius, radius] },
                { at: [thick, 0, 0], size: [radius * 0.92, radius * 0.92] },
            ],
            { sides, start: 0, end: 0 },
        ),
        paintPlain(one),
    );

/** A guard's cap: high at the front, with a glossy peak, a pale band and a badge. */
const peakedCap: BuildWorn = ({ color: hex, trim = 0xb08d4c }, createMaterial) => {
    const [wool, brass, cream] = [color(hex), color(trim), color(0xc9bfa6)];
    const black = color(0x1b1a1e);
    // The top leans back, so that the cap looks up at the front.
    const top = [
        createTube(
            [
                [0, 0, 0.33, 0.33, 0.33],
                [0.13, 0.01, 0.43, 0.4, 0.415],
                [0.17, 0.01, 0.415, 0.385, 0.4],
                [0.2, 0.01, 0.3, 0.28, 0.28],
            ],
            12,
            paintPlain(wool, 0.4),
            { end: -0.012 },
        ),
        createBand(0.14, 0.022, [0.44, 0.41, 0.425], cream, 12),
    ].map((one) => placeShape(one, [0, 0.075, 0], [0, 0, 0.13]));
    const peak = placeShape(
        paintShape(
            createLoft(
                [-1.15, -0.85, -0.45, 0, 0.45, 0.85, 1.15].map((around) => {
                    const deep = 0.02 + 0.1 * Math.cos(around);
                    const out = 0.3 + deep;
                    return {
                        at: [Math.cos(around) * out, 0, Math.sin(around) * out] as const,
                        size: [0.016, deep] as const,
                    };
                }),
                { angles: SQUARE, start: 0, end: 0 },
            ),
            // Glossy: it has the sky in it.
            (corner, normal) =>
                paint
                    .copy(black)
                    .multiplyScalar(1 + 1.6 * ramp(normal.y, 0.3, 1) * ramp(corner.x, 0.3, 0.5)),
        ),
        [0.05, -0.05, 0],
        [0, 0, -0.32],
    );
    const badge = [
        createDisc(0.078, 0.03, brass, 8),
        // A wave.
        ...[-0.036, 0, 0.036].map((z, index) =>
            createBlock([0.03, 0, z], [0.014, 0.022, 0.046], black, [index % 2 ? 0.7 : -0.7, 0, 0]),
        ),
    ].map((one) => placeShape(one, [0.36, 0.13, 0], [0, 0, -0.42]));
    return buildPainted(
        createMaterial,
        [
            createTube(
                [
                    [-0.07, 0, 0.325, 0.325, 0.325],
                    [0.09, 0, 0.332, 0.332, 0.332],
                ],
                12,
                paintPlain(wool),
                { start: 0 },
            ),
            createBand(-0.002, 0.075, [0.342, 0.342, 0.342], cream, 12),
            createBand(-0.045, 0.02, [0.348, 0.348, 0.348], brass, 12),
            ...top,
            peak,
            ...badge,
        ],
        [],
    );
};

/** A circlet that carries the orbits of a small solar system around the head. */
const orrery: BuildWorn = ({ color: hex, trim = 0x6fb7d6 }, createMaterial) => {
    const [brass, glass] = [color(hex), color(trim)];
    // Both orbits cross at the sides, where the circlet holds them, and keep clear of the face.
    const middle = 0.16;
    const orbits = [
        { radius: 0.5, turn: [0, 0, 0.36] as const, thick: 0.014 },
        { radius: 0.62, turn: [0.3, 0, 0.02] as const, thick: 0.012 },
    ] as const;
    const rings = orbits.map(({ radius, turn, thick }) =>
        placeShape(createHoop(radius, thick, thick * 1.5, brass, 28), [0, middle, 0], turn),
    );
    const onOrbit = (shape: THREE.BufferGeometry, orbit: 0 | 1, around: number) => {
        const { radius, turn } = orbits[orbit];
        shape.translate(Math.cos(around) * radius, 0, Math.sin(around) * radius);
        return placeShape(shape, [0, middle, 0], turn);
    };
    const planet = (orbit: 0 | 1, around: number, size: number, one: THREE.Color) =>
        onOrbit(createBall([0, 0, 0], size, one), orbit, around);
    const arms = [-1, 1].map((side) =>
        paintShape(
            createLoft(
                [
                    { at: [0, 0.03, side * 0.33], size: [0.018, 0.02] },
                    { at: [0, 0.1, side * 0.42], size: [0.014, 0.016] },
                    { at: [0, middle, side * 0.5], size: [0.018, 0.02] },
                ],
                { up: [1, 0, 0], sides: 4, start: 0, end: 0.01 },
            ),
            paintPlain(brass),
        ),
    );
    return buildPainted(
        createMaterial,
        [
            createHoop(0.335, 0.022, 0.042, brass, 16),
            createHoop(0.342, 0.022, 0.009, darken(brass, 0.6), 16),
            ...rings,
            ...arms,
            planet(0, 2.5, 0.075, color(0x9a5f4a)),
            planet(0, -0.55, 0.06, glass),
            planet(1, 0.75, 0.062, color(0xb9a878)),
            planet(1, 3.9, 0.085, darken(glass, 0.6)),
            // Around the largest of them, a ring of its own.
            onOrbit(createHoop(0.125, 0.018, 0.008, brass, 12).rotateX(0.5), 1, 3.9),
        ],
        [
            // The sun, on the brow.
            createBall([0.36, 0.045, 0], 0.052, color(0xffd98a)),
        ],
    );
};

/** Copper all around the head, with windows: big at the front, behind a grille, and one at each side. */
const divingHelmet: BuildWorn = ({ color: hex, trim = 0x4f7f74 }, createMaterial) => {
    const [copper, green] = [color(hex), color(trim)];
    const brass = color(0x9c7a42);
    const middle = -0.2;
    const patina: Paint = (corner, normal) =>
        paint
            .copy(copper)
            // Where water stays: towards the collar, and a little on top.
            .lerp(green, 0.9 * ramp(corner.y, -0.26, -0.42) + 0.4 * ramp(corner.y, 0.06, 0.18))
            .multiplyScalar(1 - 0.35 * ramp(normal.y, 0, -0.9));
    const dome = createUpright(
        [
            [-0.5, 0, 0.3, 0.3, 0.3],
            [-0.4, 0, 0.355, 0.355, 0.35],
            [-0.27, 0, 0.395, 0.395, 0.39],
            [-0.12, 0, 0.395, 0.395, 0.39],
            [0.02, 0, 0.345, 0.345, 0.34],
            [0.12, 0, 0.25, 0.25, 0.25],
            [0.18, 0, 0.13, 0.13, 0.13],
        ],
        12,
        { start: 0, end: 0.012 },
    );
    const bolts = Array.from({ length: 8 }, (_, index) => {
        const around = ((index + 0.5) / 8) * Math.PI * 2;
        return createBall(
            [Math.cos(around) * 0.375, -0.475, Math.sin(around) * 0.375],
            0.03,
            brass,
            5,
        );
    });
    /** A window with a thick rim, looking along x. */
    const frame = (radius: number) =>
        paintShape(
            createLoft(
                [
                    { at: [-0.1, 0, 0], size: [radius * 1.12, radius * 1.12] },
                    { at: [0.035, 0, 0], size: [radius * 1.12, radius * 1.12] },
                    { at: [0.055, 0, 0], size: [radius, radius] },
                    { at: [0.056, 0, 0], size: [radius * 0.8, radius * 0.8] },
                ],
                { sides: 10 },
            ),
            paintPlain(brass),
        );
    const pane = (radius: number) =>
        paintShape(
            createLoft(
                [
                    { at: [0.045, 0, 0], size: [radius * 0.82, radius * 0.82] },
                    { at: [0.06, 0, 0], size: [radius * 0.8, radius * 0.8] },
                ],
                { sides: 10, start: 0, end: 0.02 },
            ),
            // Dark glass, with the light of somewhere else in its upper half.
            (corner) => paint.setHex(0x16282c).lerp(PANE, ramp(corner.y, -0.1, 0.18) * 0.7),
            0.1,
        );
    const [front, side] = [0.225, 0.13];
    const looks = [
        { radius: front, at: [0.35, middle + 0.01, 0] as const, turn: 0 },
        { radius: side, at: [0.03, middle + 0.01, 0.375] as const, turn: -Math.PI / 2 },
        { radius: side, at: [0.03, middle + 0.01, -0.375] as const, turn: Math.PI / 2 },
    ];
    const bars = [
        ...[-0.075, 0.075].map((z) => createBlock([0.075, 0, z], [0.02, front * 2, 0.022], brass)),
        createBlock([0.08, 0, 0], [0.02, 0.022, front * 2.05], brass),
    ].map((one) => one.translate(0.35, middle + 0.01, 0));
    // Where the hose for the air goes in.
    const inlet = createLoft(
        [
            { at: [-0.3, 0.0, 0], size: [0.075, 0.075] },
            { at: [-0.42, 0.06, 0], size: [0.07, 0.07] },
            { at: [-0.48, 0.0, 0], size: [0.06, 0.06] },
            { at: [-0.5, -0.1, 0], size: [0.06, 0.06] },
        ],
        { up: [0, 0, 1], sides: 7, start: 0, end: 0 },
    );
    return buildPainted(
        createMaterial,
        [
            paintShape(dome, patina, 0.06),
            createTube(
                [
                    [-0.54, 0, 0.36, 0.36, 0.36],
                    [-0.52, 0, 0.42, 0.42, 0.42],
                    [-0.485, 0, 0.42, 0.42, 0.42],
                    [-0.465, 0, 0.36, 0.36, 0.36],
                ],
                12,
                paintPlain(darken(copper, 0.8)),
                { start: 0, end: 0 },
            ),
            ...bolts,
            // A rubber neck, which reaches down into the collar of a suit.
            createTube(
                [
                    [-0.7, 0, 0.19, 0.19, 0.19],
                    [-0.52, 0, 0.21, 0.21, 0.21],
                ],
                10,
                paintPlain(color(0x2f2b28)),
            ),
            ...looks.map(({ radius, at, turn }) => placeShape(frame(radius), at, [0, turn, 0])),
            ...bars,
            paintShape(inlet, paintPlain(brass)),
        ],
        looks.map(({ radius, at, turn }) => placeShape(pane(radius), at, [0, turn, 0])),
    );
};

/** A flying cap lined with sheepskin, its flaps loose, and big goggles pushed up on the forehead. */
const aviatorGoggles: BuildWorn = ({ color: hex, trim = 0xb08d4c }, createMaterial) => {
    const [leather, brass, fleece] = [color(hex), color(trim), color(0xcdbfa2)];
    const flaps = [-1, 1].flatMap((side) => {
        // They stand off a little, over hair and ears.
        const flap = (inwards: number, wide: number) =>
            createLoft(
                [
                    { at: [-0.02, 0.02, side * (0.33 - inwards)], size: [0.022, 0.15 * wide] },
                    { at: [-0.02, -0.1, side * (0.4 - inwards)], size: [0.024, 0.14 * wide] },
                    { at: [-0.015, -0.24, side * (0.47 - inwards)], size: [0.022, 0.085 * wide] },
                ],
                { up: [0, 0.4, side], sides: 6, start: 0, end: 0.03 },
            );
        return [
            paintShape(flap(0, 1), paintPlain(leather)),
            paintShape(flap(0.026, 1.12), paintPlain(fleece)),
        ];
    });
    const glasses = [-1, 1].map((side) => ({
        at: [0.34, 0.075, side * 0.135] as const,
        turn: [0, -side * 0.3, 0.3] as const,
    }));
    return buildPainted(
        createMaterial,
        [
            createTube(
                [
                    [-0.07, 0, 0.335, 0.37, 0.335],
                    [0.06, 0, 0.335, 0.38, 0.335],
                    [0.17, 0, 0.275, 0.33, 0.28],
                    [0.245, 0, 0.16, 0.2, 0.165],
                ],
                10,
                paintPlain(leather),
                { start: 0, end: 0.02 },
            ),
            // The seam over the top.
            paintShape(
                createLoft(
                    [
                        { at: [0.335, 0.06, 0], size: [0.016, 0.03] },
                        { at: [0.275, 0.175, 0], size: [0.016, 0.03] },
                        { at: [0.16, 0.248, 0], size: [0.016, 0.03] },
                        { at: [0, 0.268, 0], size: [0.016, 0.03] },
                        { at: [-0.2, 0.248, 0], size: [0.016, 0.03] },
                        { at: [-0.33, 0.175, 0], size: [0.016, 0.03] },
                        { at: [-0.38, 0.06, 0], size: [0.016, 0.03] },
                    ],
                    { up: [0, 1, 0], angles: SQUARE, start: 0, end: 0 },
                ),
                paintPlain(darken(leather, 0.65)),
            ),
            // The lining, along the edge.
            createTube(
                [
                    [-0.11, 0, 0.335, 0.37, 0.335],
                    [-0.075, 0, 0.385, 0.42, 0.385],
                    [-0.025, 0, 0.345, 0.38, 0.345],
                ],
                10,
                paintPlain(fleece),
                { start: 0, end: 0 },
            ),
            createBand(0.055, 0.06, [0.348, 0.392, 0.348], darken(LEATHER, 0.9), 10),
            ...flaps,
            ...glasses.map(({ at, turn }) => placeShape(createDisc(0.13, 0.07, brass), at, turn)),
            createBlock([0.385, 0.08, 0], [0.04, 0.035, 0.09], brass),
        ],
        glasses.map(({ at, turn }) =>
            placeShape(createDisc(0.098, 0.012, color(0x7fa3b0)).translate(0.066, 0, 0), at, turn),
        ),
    );
};

/** The parts of a head that hats can hide. */
export interface HeadParts {
    /** The face and all the hair, but not antlers. */
    all: THREE.Object3D;
    /** See `PersonPart`. */
    crest?: THREE.Object3D;
}

/** What nobody sees of a head in a hat, as it is inside of it. */
type Hidden = 'nothing' | 'crest' | 'head';

/** Shows a head as it is in hats that hide this much. */
export function hideUnderHat(parts: HeadParts | undefined, hidden: readonly Hidden[]): void {
    if (!parts) return;
    parts.all.visible = !hidden.includes('head');
    if (parts.crest) parts.crest.visible = !hidden.includes('crest');
}

/** How to build each hat, and what it hides. */
export const hatModels: Readonly<Record<HatName, { build: BuildWorn; hides: Hidden }>> = {
    headband: { build: headband, hides: 'nothing' },
    crown: { build: crown, hides: 'nothing' },
    pointedHat: { build: pointedHat, hides: 'nothing' },
    peakedCap: { build: peakedCap, hides: 'crest' },
    orrery: { build: orrery, hides: 'nothing' },
    divingHelmet: { build: divingHelmet, hides: 'head' },
    aviatorGoggles: { build: aviatorGoggles, hides: 'crest' },
};
