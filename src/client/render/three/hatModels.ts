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
    createBlade,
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
/** A welding seam, seen through dark glass. */
const SEAM = color(0xffc24a);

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
    // Its inner edge is behind the band all around, and at the front right at the bottom of that.
    const peak = placeShape(
        paintShape(
            createLoft(
                [-1.15, -0.85, -0.45, 0, 0.45, 0.85, 1.15].map((around) => {
                    const deep = 0.02 + 0.075 * Math.cos(around);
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
        [0.012, 0.014, 0],
        [0, 0, -0.2],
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

/** How far out something is, and how high, at each angle around the head. 0 is the front, and a quarter turn her right. */
type Rim = (around: number) => readonly [out: number, y: number];

/** The same all the way around. */
const even =
    (out: number, y: number): Rim =>
    () => [out, y];

/** Wider behind the temples than at the brow, as hair is. */
const getRoom = (around: number) => 0.048 * ramp(Math.cos(around), 0.6, -0.1);
const roomy =
    (out: number, y: number): Rim =>
    (around) => [out + getRoom(around), y];

/** 1 at the front, 0 at the back. */
const getFront = (around: number) => (1 + Math.cos(around)) / 2;

/** From 0 to 1, always the same for the same number. */
const scatter = (seed: number) => {
    const hash = Math.sin(seed * 91.7 + 3.1) * 43758.5453;
    return hash - Math.floor(hash);
};

/**
 * Cloth, straw or a shell around the head, of rims that may be uneven, unlike those of a loft: from the middle of its top
 * outwards and down, and back in underneath. Each quad between two rims is one face. With `from` and `to` it goes only
 * part of the way, as a peak does.
 */
function createShell(
    rims: readonly Rim[],
    columns: number,
    { from = 0, to = Math.PI * 2 }: { from?: number; to?: number } = {},
): THREE.BufferGeometry {
    const points: number[] = [];
    const normals: number[] = [];
    const place = (rim: Rim, column: number) => {
        // The last one meets the first exactly.
        const isWhole = to - from > 6.28;
        const around = from + ((isWhole ? column % columns : column) / columns) * (to - from);
        const [out, y] = rim(around);
        return new THREE.Vector3(Math.cos(around) * out, y, Math.sin(around) * out);
    };
    rims.slice(1).forEach((outer, index) => {
        const inner = rims[index] ?? outer;
        for (let column = 0; column < columns; column++) {
            const [a, b] = [place(inner, column), place(inner, column + 1)];
            const [d, c] = [place(outer, column), place(outer, column + 1)];
            const halves = [
                [a, b, c],
                [a, c, d],
            ] as const;
            const ways = halves.map(([one, two, three]) =>
                two.clone().sub(one).cross(three.clone().sub(one)),
            );
            const normal = ways.reduce((sum, way) => sum.clone().add(way)).normalize();
            halves.forEach((half, at) => {
                if ((ways[at]?.lengthSq() ?? 0) < 1e-14) return;
                for (const { x, y, z } of half) {
                    points.push(x, y, z);
                    normals.push(normal.x, normal.y, normal.z);
                }
            });
        }
    });
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return shape;
}

/** A strip that lies on something along the points, from one end to the other. */
const createStrip = (points: readonly Three[], wide: number, thick: number, how: Paint) =>
    paintShape(
        createLoft(
            points.map((at) => ({ at, size: [thick, wide] as const })),
            { up: [0, 1, 0], angles: SQUARE, start: 0, end: 0 },
        ),
        how,
    );

/** Something flat made to look along x, put on the outside of a hat: turned around it, and leaning back by `lean`. */
const putOn = (
    shape: THREE.BufferGeometry,
    around: number,
    [out, y]: readonly [number, number],
    lean: number,
) => shape.rotateZ(lean).translate(out, y, 0).rotateY(-around);

/** Soft wool in eight panels that puff out between their seams, with a short peak, askew. One panel was replaced. */
const flatCap: BuildWorn = ({ color: hex, trim = 0x5a2430 }, createMaterial) => {
    const [wool, wine, brass] = [color(hex), color(trim), color(0xa8874a)];
    const [columns, replaced] = [16, 5];
    const crown = (out: number, y: number): Rim => {
        return (around) => {
            const isSeam = Math.round((around / Math.PI / 2) * columns) % 2 === 0;
            const [forward, back] = [Math.cos(around), 1 - getFront(around)];
            // It falls forward onto the peak, and slouches at the back, to one side more than to the other.
            return [
                out *
                    (isSeam ? 0.965 : 1.01) *
                    (0.93 + 0.19 * back + 0.04 * Math.sin(around) - 0.09 * Math.sin(around) ** 2),
                y - (isSeam ? 0.014 : 0) - 0.2 * out * forward - 0.05 * out * Math.sin(around * 2),
            ];
        };
    };
    const paintWool: Paint = (corner, normal, middle) => {
        const turn = (Math.atan2(middle.z, middle.x) + Math.PI * 2) % (Math.PI * 2);
        const panel = Math.floor((turn / Math.PI / 2) * 8);
        paint.copy(wool).multiplyScalar(panel % 2 ? 1.12 : 0.92);
        if (panel === replaced) paint.lerp(wine, 0.55);
        return paint.multiplyScalar(
            (1 - 0.45 * ramp(normal.y, 0.1, -0.9)) * (1 - 0.3 * ramp(corner.y, 0.05, -0.05)),
        );
    };
    const reach = 1.12;
    const peak = (more: number, y: number): Rim => {
        return (around) => {
            const out = Math.cos((around / reach) * (Math.PI / 2)) ** 0.7;
            return [0.315 + more * out, y - 0.42 * more * out];
        };
    };
    return buildPainted(
        createMaterial,
        [
            paintShape(
                createShell(
                    [
                        even(0, 0.18),
                        crown(0.18, 0.178),
                        crown(0.32, 0.145),
                        crown(0.41, 0.085),
                        crown(0.415, 0.05),
                        (around) => [0.325 + getRoom(around), 0.02 - 0.07 * Math.cos(around)],
                    ],
                    columns,
                ),
                paintWool,
                0.06,
            ),
            paintShape(
                createShell(
                    // Up to where the crown begins, which is lower at the front.
                    [
                        (around) => [0.332 + getRoom(around), 0.035 - 0.07 * Math.cos(around)],
                        roomy(0.338, -0.085),
                        roomy(0.32, -0.09),
                    ],
                    16,
                ),
                paintPlain(wine),
            ),
            paintShape(
                createShell(
                    [
                        peak(0, -0.045),
                        peak(0.19, -0.03),
                        peak(0.27, -0.035),
                        peak(0.262, -0.063),
                        peak(0, -0.07),
                    ],
                    8,
                    { from: -reach, to: reach },
                ),
                paintPlain(darken(wool, 0.85), 0.5),
            ),
            createTube(
                [
                    [0.165, 0, 0.042, 0.042, 0.042],
                    [0.198, 0, 0.036, 0.036, 0.036],
                ],
                7,
                paintPlain(brass),
                { end: 0.012 },
            ),
        ].map((one) => placeShape(one, [0, 0.005, 0], [0.12, -0.2, 0])),
        [],
    );
};

/** An oilskin rain hat: a gutter at the front, and a long flap that keeps the rain off the neck. */
const souwester: BuildWorn = ({ color: hex, trim = 0x59604c }, createMaterial) => {
    const [oilskin, rubber] = [color(hex), color(trim)];
    const [mud, steel] = [color(0x4b3d2b), color(0x85868a)];
    const paintOilskin: Paint = (corner, normal, middle) => {
        const out = Math.hypot(corner.x, corner.z);
        const speck = scatter(Math.round(middle.x * 60) + Math.round(middle.z * 60) * 7);
        return (
            paint
                .copy(oilskin)
                .multiplyScalar(1 - 0.5 * ramp(normal.y, 0, -0.8))
                // Dark in the fold where the brim begins, and dried mud along the flap.
                .multiplyScalar(
                    1 - 0.3 * ramp(Math.abs(out - 0.35), 0.07, 0) * ramp(out, 0.3, 0.33),
                )
                .lerp(mud, ramp(out, 0.4, 0.62) * (speck > 0.4 ? 0.9 : 0.4))
        );
    };
    /** The brim, this far along to its edge, from 0 to 1. */
    const brim = (part: number, lower = 0): Rim => {
        return (around) => {
            const front = getFront(around);
            const back = (1 - front) ** 1.6;
            const wide = 0.12 + 0.25 * back;
            const wave = 0.012 * Math.sin(around * 5 + 1) * part;
            const fall = 0.06 * (1 - front) + 0.2 * back;
            const gutter = 0.13 * ramp(front, 0.72, 1) * part ** 2;
            return [
                0.345 + getRoom(around) + wide * part + wave,
                -0.03 - fall * part ** 2 + gutter + wave - lower,
            ];
        };
    };
    const profile = [
        [0, 0.245],
        [0.15, 0.228],
        [0.262, 0.165],
        [0.328, 0.06],
        [0.345, -0.03],
    ] as const;
    const seams = [0.4, 1.45, 2.5, 3.55, 4.6, 5.65].map((turn) =>
        createStrip(
            profile.map(
                ([out, y], index) => [out + (index < 2 ? 0 : getRoom(turn)), y, 0] as const,
            ),
            0.017,
            0.013,
            paintPlain(darken(oilskin, 0.62)),
        ).rotateY(-turn),
    );
    const rivets = Array.from({ length: 9 }, (_, index) => {
        const around = 0.35 + (index / 9) * Math.PI * 2;
        return putOn(createDisc(0.022, 0.012, steel, 6), around, [0.349 + getRoom(around), 0], 0.2);
    });
    return buildPainted(
        createMaterial,
        [
            paintShape(
                createShell(
                    [
                        ...profile.map(([out, y], index) => (index < 2 ? even : roomy)(out, y)),
                        brim(0.5),
                        brim(1),
                        brim(0.98, 0.02),
                        brim(0.5, 0.02),
                        brim(0, 0.02),
                    ],
                    18,
                ),
                paintOilskin,
                0.07,
            ),
            ...seams,
            paintShape(
                createShell([roomy(0.345, 0.032), roomy(0.357, -0.03)], 18),
                paintPlain(rubber),
            ),
            ...rivets,
        ],
        [],
    );
};

/** A scuffed shell with ridges along its top, and a lamp whose cable runs to a battery at the back. */
const hardHat: BuildWorn = ({ color: hex, trim = 0xb8b8a4 }, createMaterial) => {
    const [orange, strip] = [color(hex), color(trim)];
    const [black, pale] = [color(0x242326), color(0xc49a78)];
    const profile = [
        [0, 0.27],
        [0.15, 0.255],
        [0.27, 0.19],
        [0.342, 0.08],
        [0.362, -0.04],
    ] as const;
    /** How high the shell is, this far from its middle. */
    const getHeight = (out: number): number => {
        const after = Math.max(
            1,
            profile.findIndex(([far]) => far >= out),
        );
        const [[near, high], [far, low]] = [profile[after - 1] ?? [0, 0], profile[after] ?? [1, 0]];
        return high + ((low - high) * (out - near)) / (far - near);
    };
    const paintShell: Paint = (corner, normal, middle) => {
        const scuff = scatter(Math.round(middle.x * 80) * 3 + Math.round(middle.z * 80) * 11);
        return paint
            .copy(orange)
            .lerp(pale, scuff > 0.84 ? 0.5 : 0)
            .lerp(black, scuff < 0.12 ? 0.3 : 0)
            .multiplyScalar(
                (1 - 0.4 * ramp(normal.y, 0, -0.9)) * (1 - 0.25 * ramp(corner.y, 0.05, -0.06)),
            );
    };
    const brim = (more: number, y: number): Rim => {
        return (around) => {
            const front = ramp(Math.cos(around), 0.15, 1);
            return [0.362 + more * (1 + 2.6 * front), y - 0.035 * front];
        };
    };
    const ridges = [
        { z: 0, wide: 0.045, far: 0.33 },
        { z: 0.125, wide: 0.026, far: 0.27 },
        { z: -0.125, wide: 0.026, far: 0.27 },
    ].map(({ z, wide, far }) =>
        createStrip(
            [-1, -0.8, -0.45, 0, 0.45, 0.8, 1].map((part) => {
                const x = part * far;
                // Its ends run into the shell.
                const over = Math.abs(part) === 1 ? -0.02 : 0.004;
                return [x, getHeight(Math.hypot(x, z)) + over, z] as const;
            }),
            wide,
            0.024,
            paintShell,
        ),
    );
    const lampAt: Three = [0.352, 0.065, 0];
    const cable = paintShape(
        createLoft(
            [0.12, 0.45, 0.9, 1.4, 1.9, 2.4, 2.9].map((around, index) => {
                const [out, y] = [0.366, 0.066 - 0.012 * (index % 2)];
                return {
                    at: [Math.cos(around) * out, y, Math.sin(around) * out] as const,
                    size: [0.013, 0.013] as const,
                };
            }),
            { sides: 5, start: 0, end: 0 },
        ),
        paintPlain(black),
    );
    // A warning, half as old as the hat.
    const sticker = [
        createBlock([0, 0, 0], [0.012, 0.1, 0.1], color(0xc9a63a)),
        createBlock([0.007, 0.02, 0.008], [0.01, 0.05, 0.02], black, [0.5, 0, 0]),
        createBlock([0.007, -0.02, -0.008], [0.01, 0.05, 0.02], black, [0.5, 0, 0]),
    ].map((one) => putOn(one, -1.96, [0.318, 0.13], 0.58));
    /** It stands off the head all around, hair and all. */
    const widen = (one: THREE.BufferGeometry) =>
        placeShape(one, [0, 0, 0], [0, 0, 0], [1.06, 1, 1.06]);
    return buildPainted(
        createMaterial,
        [
            paintShape(
                createShell(
                    [
                        ...profile.map(([out, y]) => even(out, y)),
                        brim(0.042, -0.055),
                        brim(0.04, -0.078),
                        brim(-0.03, -0.065),
                    ],
                    16,
                ),
                paintShell,
                0.05,
            ),
            ...ridges,
            paintShape(
                createShell([even(0.36, 0.034), even(0.373, -0.016)], 16),
                (_corner, _normal, middle) =>
                    // Worn off in one place.
                    paint
                        .copy(strip)
                        .multiplyScalar(
                            Math.abs(Math.atan2(middle.z, middle.x) + 2.6) < 0.4 ? 0.5 : 1.1,
                        ),
            ),
            createBlock([0.34, 0.06, 0], [0.06, 0.1, 0.1], black),
            createDisc(0.075, 0.075, darken(strip, 0.45), 9).translate(...lampAt),
            cable,
            createBlock([-0.375, 0.06, 0], [0.07, 0.1, 0.17], black, [0, 0, -0.12]),
            ...sticker,
        ].map(widen),
        [
            createDisc(0.055, 0.012, color(0xffe2a6), 9).translate(
                lampAt[0] + 0.07,
                lampAt[1],
                lampAt[2],
            ),
        ].map(widen),
    );
};

/** Small and close, its peak flipped up, with tape over the top that shines back at headlights. */

const cyclingCap: BuildWorn = ({ color: hex, trim = 0xb9c45a }, createMaterial) => {
    const [teal, tape] = [color(hex), color(trim)];
    const [black, mud] = [color(0x26282a), color(0x5a4a36)];
    const profile = [
        [0, 0.21],
        [0.15, 0.2],
        [0.275, 0.145],
        [0.34, 0.04],
        [0.345, -0.075],
    ] as const;
    const crown = ([out, y]: readonly [number, number]): Rim => {
        return (around) => {
            // Elastic gathers it at the back.
            const gather = ramp(Math.cos(around), -0.75, -0.95) * ramp(y, 0.1, -0.07);
            // Soft, so it falls in a little between its seams.
            const isIn = Math.round((around / Math.PI / 2) * 14) % 2 === 0;
            const soft = isIn && y > 0 ? 0.055 : 0;
            const room = ramp(out, 0.15, 0.3) * getRoom(around);
            return [out * (1 - 0.03 * gather - soft) + room, y - soft * 0.3];
        };
    };
    const paintCloth: Paint = (corner, normal, middle) => {
        const back = ramp(corner.x, -0.05, -0.33) * ramp(corner.y, 0.16, -0.05);
        const speck = scatter(Math.round(middle.y * 70) + Math.round(middle.z * 70) * 5);
        // A darker patch over one ear.
        const isPatch = middle.z > 0.2 && middle.x < 0.06 && middle.x > -0.15 && middle.y > 0;
        return paint
            .copy(teal)
            .multiplyScalar(isPatch ? 0.62 : 1)
            .multiplyScalar(1 - 0.3 * ramp(normal.y, 0, -0.9))
            .lerp(mud, back * speck * 0.8);
    };
    /** Over the middle, from the brow to the nape, this far off the cloth. */
    const over = (off: number): Three[] => {
        const half = profile.slice(1).map(([out, y]) => [out + off * 0.8, y + off * 0.5] as const);
        return [
            ...half.toReversed().map(([out, y]) => [out, y, 0] as const),
            [0, 0.21 + off, 0],
            ...half.map(
                ([out, y]) => [-out - ramp(out, 0.15, 0.3) * getRoom(Math.PI), y, 0] as const,
            ),
        ];
    };
    const reach = 1.05;
    /** The peak, this far up, and this far ahead of where it is folded. */
    const peak = (tall: number, ahead: number): Rim => {
        return (around) => {
            const up = Math.cos((around / reach) * (Math.PI / 2)) ** 0.6;
            return [0.352 + ahead + 0.62 * tall * up, -0.062 + tall * up];
        };
    };
    return buildPainted(
        createMaterial,
        [
            paintShape(
                createShell([...profile.map(crown), roomy(0.31, -0.08)], 14),
                paintCloth,
                0.08,
            ),
            createStrip(over(0.004), 0.12, 0.01, paintPlain(black)),
            createStrip(over(0.013), 0.042, 0.01, paintPlain(tape, 0)),
            createTube(
                [
                    [-0.085, 0, 0.352, 0.397, 0.4],
                    [-0.045, 0, 0.35, 0.395, 0.398],
                ],
                14,
                paintPlain(black),
            ),
            ...(
                [
                    [
                        [
                            peak(0, 0),
                            peak(0.14, -0.012),
                            peak(0.23, 0),
                            peak(0.228, 0.024),
                            peak(0.195, 0.022),
                        ],
                        black,
                    ],
                    // Its underside, which is what shows, has faded less.
                    [[peak(0.195, 0.022), peak(0.12, 0.012), peak(0, 0.022)], darken(teal, 1.6)],
                ] as const
            ).map(([rims, one]) =>
                paintShape(createShell(rims, 10, { from: -reach, to: reach }), paintPlain(one)),
            ),
            createStrip(
                [
                    [0.379, -0.055, 0],
                    [0.443, 0.058, 0],
                    [0.499, 0.133, 0],
                ],
                0.042,
                0.008,
                paintPlain(tape, 0),
            ),
        ],
        [],
    );
};

/** One flower that looks up along y, with two leaves below it. */
const createFlower = (petals: THREE.Color, leaf: THREE.Color) => [
    ...Array.from({ length: 8 }, (_, index) => {
        const around = (index / 8) * Math.PI * 2;
        const [x, z] = [Math.cos(around), Math.sin(around)];
        return paintShape(
            createBlade(
                [x * 0.02, 0, z * 0.02],
                [x * 0.135, 0.03 + 0.012 * (index % 3), z * 0.135],
                0.042,
                [0, 1, 0],
            ),
            (corner) =>
                paint
                    .copy(petals)
                    .multiplyScalar(0.65 + 0.4 * ramp(Math.hypot(corner.x, corner.z), 0.02, 0.09)),
            0.06,
        );
    }),
    createBall([0, 0.018, 0], 0.034, color(0xd9a63c), 6),
    ...[-0.5, 1.6].map((around) =>
        paintShape(
            createBlade(
                [0, -0.03, 0],
                [Math.cos(around) * 0.2, -0.015, Math.sin(around) * 0.2],
                0.05,
                [0, 1, 0],
            ),
            paintPlain(leaf),
        ),
    ),
];

/** Wide and woven, with a ribbon and a flower that is still alive. Its edge comes apart in one place. */
const strawHat: BuildWorn = ({ color: hex, trim = 0x5f7d4a }, createMaterial) => {
    const [straw, green] = [color(hex), color(trim)];
    const columns = 26;
    const frayed = 2.35;
    const getColumn = (around: number) => Math.round((around / Math.PI / 2) * columns);
    const isFrayed = (around: number) => Math.abs(around - frayed) < 0.5;
    const [start, end] = [0.332, 0.7];
    /** The brim, this far along to its edge, from 0 to 1. */
    const brim = (part: number, lower = 0): Rim => {
        return (around) => {
            // Less in the row before the last, or the brim would fold over itself.
            const share = part > 0.9 ? 1 : part > 0.8 ? 0.45 : 0;
            const torn = isFrayed(around) ? share * (0.02 + 0.08 * scatter(getColumn(around))) : 0;
            // It sags at the front and back, less at the sides, where some have ears.
            const sag = 0.015 + (Math.cos(around) > 0 ? 0.08 : 0.045) * Math.cos(around) ** 2;
            const wave = 0.035 * Math.sin(around * 3 + 0.8) + 0.012 * Math.sin(around * 7);
            return [
                start + getRoom(around) * (1 - part) + (end - start) * part - torn,
                -0.005 + (wave - sag) * part ** 1.4 - lower,
            ];
        };
    };
    const rows = [1, 2, 3, 4, 5, 6, 7].map((row) => row / 7);
    const paintStraw: Paint = (corner, normal, middle) => {
        const out = Math.hypot(middle.x, middle.z);
        const column = Math.floor(
            ((Math.atan2(middle.z, middle.x) / Math.PI / 2 + 1) % 1) * columns,
        );
        const row = out < start ? Math.round(middle.y * 16) : Math.floor((out - start) * 18);
        // Over one and under the next, as it is woven.
        const isOver = (column + row) % 2 === 0;
        return paint
            .copy(straw)
            .multiplyScalar((isOver ? 1.05 : 0.9) + 0.14 * (scatter(column * 9 + row) - 0.5))
            .multiplyScalar(1 - 0.5 * ramp(normal.y, 0, -0.8))
            .multiplyScalar(
                1 -
                    0.3 *
                        ramp(Math.hypot(corner.x, corner.z), 0.42, 0.33) *
                        ramp(corner.y, 0.03, 0),
            );
    };
    const loose = Array.from({ length: 8 }, (_, index) => {
        const around = frayed - 0.42 + index * 0.12;
        const [from, far] = [0.57, 0.71 + 0.1 * scatter(index + 40)];
        const [y] = [-0.04 + 0.03 * scatter(index + 7)];
        const askew = around + 0.16 * (scatter(index + 20) - 0.5);
        return paintShape(
            createBlade(
                [Math.cos(around) * from, -0.02, Math.sin(around) * from],
                [Math.cos(askew) * far, y - 0.02, Math.sin(askew) * far],
                0.013,
                [0, 1, 0],
            ),
            paintPlain(darken(straw, index % 2 ? 1.2 : 0.9)),
        );
    });
    const knotAt = 3.6;
    const tails = [-0.16, 0.14].map((aside, index) =>
        paintShape(
            createLoft(
                (
                    [
                        [0.35, 0.06, 0],
                        [0.44, 0.045, 0.4],
                        [0.56, 0.01, 0.8],
                        [0.71 + index * 0.05, -0.035, 1],
                        [0.76 + index * 0.05, -0.14, 1.1],
                    ] as const
                ).map(([out, y, part]) => ({
                    at: [out, y, aside * part] as const,
                    size: [0.007, 0.042] as const,
                })),
                { up: [0.3, 1, 0], angles: SQUARE, start: 0, end: 0 },
            ),
            paintPlain(darken(green, index ? 0.9 : 1.1)),
        ).rotateY(-knotAt),
    );
    return buildPainted(
        createMaterial,
        [
            paintShape(
                createShell(
                    [
                        even(0, 0.215),
                        (around) => [0.15, 0.24 - 0.02 * Math.cos(around) ** 2],
                        (around) => [0.238, 0.238 - 0.02 * Math.cos(around) ** 2],
                        roomy(0.27, 0.17),
                        roomy(0.302, 0.09),
                        brim(0),
                        ...rows.map((part) => brim(part)),
                        brim(0.985, 0.02),
                        brim(0.5, 0.02),
                        brim(0, 0.02),
                    ],
                    columns,
                ),
                paintStraw,
                0.05,
            ),
            ...loose,
            paintShape(
                createShell([roomy(0.306, 0.105), roomy(0.339, 0.012)], columns),
                paintPlain(green),
            ),
            createBlock(
                [0.355, 0.06, 0],
                [0.05, 0.075, 0.07],
                darken(green, 0.8),
                [0, 0, 0.2],
            ).rotateY(-knotAt),
            ...tails,
            ...createFlower(color(0xd8a0b0), color(0x6f9a4c)).map((one) =>
                putOn(one.rotateZ(-0.75), -0.75, [0.345, 0.12], 0),
            ),
        ].map((one) => placeShape(one, [0, 0.02, 0], [0, 0, 0.05])),
        [],
    );
};

/** A disc of velvet over one brow, and a plume from it that curves back over the head. */
const fascinator: BuildWorn = ({ color: hex, trim = 0x7a5a9c }, createMaterial) => {
    const [velvet, silk] = [color(hex), color(trim)];
    const [black, light] = [color(0x1f1a28), color(0xd9b8ff)];
    const columns = 18;
    /** Gathered in folds towards the middle. */
    const fold = (out: number, y: number): Rim => {
        return (around) => {
            const isIn = Math.round((around / Math.PI / 2) * columns) % 2 === 0;
            return [out * (isIn ? 0.96 : 1), y - (isIn ? 0.012 : 0)];
        };
    };
    const at: Three = [0.17, 0.085, -0.1];
    const turn: Three = [-0.32, 0, -0.42];
    const disc = [
        paintShape(
            createShell(
                [
                    even(0, 0.05),
                    fold(0.07, 0.055),
                    fold(0.16, 0.05),
                    fold(0.21, 0.02),
                    fold(0.2, -0.005),
                    // A pad, which goes down into the hair of whoever has less of it.
                    even(0.15, -0.02),
                    even(0.1, -0.2),
                ],
                columns,
            ),
            (_corner, normal) =>
                // Velvet is lightest where it turns away.
                paint.copy(velvet).multiplyScalar(0.8 + 0.7 * ramp(normal.y, 0.95, 0.4)),
            0.12,
        ),
        createHoop(0.208, 0.012, 0.012, black, columns).translate(0, 0.006, 0),
        createBall([0, 0.06, 0], 0.036, silk, 7),
    ].map((one) => placeShape(one, at, turn));
    /** Thread that shines, along the points. */
    const createThread = (points: readonly Three[]) =>
        paintShape(
            createLoft(
                points.map((one) => ({ at: one, size: [0.006, 0.006] as const })),
                { up: [0, 1, 0.01], sides: 3, start: 0, end: 0 },
            ),
            () => paint.copy(light),
            0,
        );
    // Embroidered as a flower of five petals, with a gap where it no longer lights.
    const embroidery = createThread(
        Array.from({ length: 44 }, (_, index) => {
            const around = 0.5 + (index / 43) * 5.5;
            const out = 0.112 + 0.05 * Math.cos(around * 5);
            return [Math.cos(around) * out, 0.06, Math.sin(around) * out] as const;
        }),
    );
    const spine = new THREE.CatmullRomCurve3(
        (
            [
                [0.16, 0.1, -0.09],
                [0.27, 0.3, -0.1],
                [0.16, 0.44, -0.06],
                [-0.1, 0.46, 0],
                [-0.38, 0.4, 0.04],
                [-0.6, 0.24, 0.05],
                [-0.68, 0.06, 0.02],
                [-0.6, -0.03, 0],
            ] as const
        ).map((one) => new THREE.Vector3(...one)),
    );
    const barbs = 17;
    const plume = createLoft(
        Array.from({ length: barbs * 2 }, (_, index) => {
            const isTip = index % 2 === 1;
            const part = (Math.floor(index / 2) + (isTip ? 0.9 : 0)) / barbs;
            // Bare where it is held, widest past the middle.
            const wide = 0.012 + 0.135 * ramp(part, 0.05, 0.45) * (1 - 0.65 * ramp(part, 0.65, 1));
            return {
                at: spine.getPointAt(part).toArray(),
                size: [wide * (isTip ? 1 : 0.68), 0.014 + wide * 0.16] as const,
            };
        }),
        { up: [0, 0, 1], sides: 4, start: 0, end: 0.05 },
    );
    return buildPainted(
        createMaterial,
        [
            ...disc,
            paintShape(
                plume,
                (corner, normal) =>
                    paint
                        .copy(velvet)
                        .lerp(silk, ramp(corner.x, 0.2, -0.6))
                        .multiplyScalar(1.15 - 0.35 * ramp(normal.y, 0, -0.9)),
                0.12,
            ),
        ],
        [
            placeShape(embroidery, at, turn),
            // Along the plume, in patches.
            ...[0.06, 0.3, 0.62].map((from, patch) =>
                createThread(
                    Array.from({ length: 6 }, (_, index) => {
                        const part = from + index * (patch === 1 ? 0.05 : 0.032);
                        const here = spine.getPointAt(part);
                        const ahead = spine.getTangentAt(part);
                        // On the outside of the bend, along the ridge.
                        const off = 0.014 + 0.026 * ramp(part, 0.05, 0.45);
                        return [here.x + ahead.y * off, here.y - ahead.x * off, here.z] as const;
                    }),
                ),
            ),
        ],
    );
};

/** A shield of blued steel with a wide window that glows, on a leather hood that falls over the shoulders. */
const weldingMask: BuildWorn = ({ color: hex, trim = 0x4a2f20 }, createMaterial) => {
    const [steel, leather] = [color(hex), color(trim)];
    const [heated, rim] = [color(0x6b4a7c), darken(color(hex), 1.5)];
    const reach = 1.75;
    /** Further out in the middle, where it has a ridge, and closer to the head at its sides. */
    const shield =
        (out: number, y: number): Rim =>
        (around) => [out + 0.05 * Math.cos(around) ** 3, y];
    const paintSteel: Paint = (corner, normal, middle) =>
        paint
            .copy(steel)
            // What the heat did to it, around the window and down to the chin.
            .lerp(heated, 0.3 * scatter(Math.round(middle.y * 30) + Math.round(middle.z * 9) * 7))
            .multiplyScalar(0.95 + 0.4 * normal.y)
            .multiplyScalar(1 - 0.25 * ramp(corner.y, -0.3, -0.58));
    const [high, low, wide] = [-0.05, -0.19, 0.92];
    const window = (more: number): Rim[] => [
        shield(0.408 + more, high),
        shield(0.414 + more, (high + low) / 2),
        shield(0.41 + more, low),
    ];
    const along = [-1, -0.5, 0, 0.5, 1].map((part) => part * (wide + 0.05));
    const edge = (y: number) =>
        createStrip(
            along.map((around): Three => {
                const out = 0.425 + 0.05 * Math.cos(around) ** 3;
                return [Math.cos(around) * out, y, Math.sin(around) * out];
            }),
            0.02,
            0.022,
            paintPlain(rim),
        );
    return buildPainted(
        createMaterial,
        [
            // The hood, with a fold that stands up over the shield.
            createTube(
                [
                    [-0.68, -0.05, 0.3, 0.44, 0.5],
                    [-0.52, -0.03, 0.27, 0.36, 0.37],
                    [-0.2, -0.02, 0.36, 0.38, 0.375],
                    [0.05, -0.02, 0.35, 0.37, 0.355],
                    [0.2, -0.05, 0.25, 0.27, 0.23],
                    [0.34, -0.14, 0.07, 0.1, 0.05],
                ],
                11,
                paintPlain(leather, 0.45),
                { start: 0, end: 0.02 },
            ),
            paintShape(
                createShell(
                    [
                        shield(0.13, 0.27),
                        shield(0.27, 0.215),
                        shield(0.365, 0.1),
                        shield(0.4, -0.04),
                        shield(0.405, -0.22),
                        shield(0.33, -0.42),
                        shield(0.19, -0.62),
                        shield(0.15, -0.62),
                        shield(0.29, -0.42),
                    ],
                    12,
                    { from: -reach, to: reach },
                ),
                paintSteel,
                0.05,
            ),
            edge(high + 0.012),
            edge(low - 0.012),
            ...[-1, 1].map((side) =>
                putOn(
                    createBlock([0, 0, 0], [0.035, 0.17, 0.03], rim),
                    side * (wide + 0.04),
                    [0.425, (high + low) / 2],
                    0,
                ),
            ),
            // What it turns up on, at each temple.
            ...[-1, 1].map((side) =>
                putOn(createDisc(0.085, 0.06, rim, 9), side * 1.6, [0.375, -0.1], 0),
            ),
            ...[-0.95, -0.4, 0.4, 0.95].flatMap((around) => [
                putOn(createBall([0, 0, 0], 0.018, rim, 5), around, [0.41, 0.06], 0),
                putOn(createBall([0, 0, 0], 0.018, rim, 5), around, [0.345, -0.42], 0),
            ]),
        ],
        [
            paintShape(createShell(window(0.006), 8, { from: -wide, to: wide }), (corner) =>
                // Brighter on one side, as something burns there.
                paint
                    .setHex(0x9c3a08)
                    .lerp(SEAM, ramp(corner.z, -0.35, 0.25) * ramp(corner.y, -0.24, -0.06)),
            ),
        ],
    );
};

/** Straw, wider than the shoulders, with a net that hangs from its edge all around. */
const veiledHat: BuildWorn = ({ color: hex, trim = 0x33231a }, createMaterial) => {
    const [straw, ribbon] = [color(hex), color(trim)];
    const [columns, wide] = [26, 0.84];
    const brim =
        (part: number, lower = 0): Rim =>
        (around) => [
            0.332 + getRoom(around) * (1 - part) + (wide - 0.332) * part,
            -0.1 * part ** 1.5 + 0.012 * Math.sin(around * 5) * part - lower,
        ];
    const paintStraw: Paint = (_corner, normal, middle) => {
        const column = Math.floor(
            ((Math.atan2(middle.z, middle.x) / Math.PI / 2 + 1) % 1) * columns,
        );
        const row = Math.floor(Math.hypot(middle.x, middle.z) * 14);
        return paint
            .copy(straw)
            .multiplyScalar((column + row) % 2 ? 0.86 : 1.06)
            .multiplyScalar(1 - 0.5 * ramp(normal.y, 0, -0.8));
    };
    const threads = 22;
    /** Where the net is, this far down it, from 0 to 1. It is gathered a little towards its end. */
    const hang = (around: number, down: number): Three => {
        const out = wide - 0.015 - 0.07 * down ** 2 + 0.022 * Math.sin(around * 6) * down;
        const y = -0.1 - 0.56 * down + 0.02 * Math.sin(around * 5 + 1) * down;
        return [Math.cos(around) * out, y, Math.sin(around) * out];
    };
    const net = Array.from({ length: threads }, (_, index) => (index / threads) * Math.PI * 2);
    const thread = (points: readonly Three[]) =>
        createStrip(points, 0.011, 0.008, paintPlain(darken(ribbon, 0.75)));
    return buildPainted(
        createMaterial,
        [
            paintShape(
                createShell(
                    [
                        even(0, 0.235),
                        even(0.17, 0.25),
                        even(0.25, 0.225),
                        roomy(0.29, 0.12),
                        brim(0),
                        ...[1, 2, 3, 4, 5].map((row) => brim(row / 5)),
                        brim(0.985, 0.022),
                        brim(0.5, 0.022),
                        brim(0, 0.022),
                    ],
                    columns,
                ),
                paintStraw,
                0.05,
            ),
            paintShape(
                createShell([roomy(0.3, 0.125), roomy(0.339, 0.012)], columns),
                paintPlain(ribbon),
            ),
            // Knotted across, so that each thread goes around by two others on its way down.
            ...net.flatMap((around) =>
                [-1, 1].map((way) =>
                    thread(
                        [0, 0.33, 0.66, 1].map((down) =>
                            hang(around + (way * down * 3 * Math.PI) / threads, down),
                        ),
                    ),
                ),
            ),
            createStrip(
                [...net, 0].map((around) => hang(around, 1)),
                0.014,
                0.012,
                paintPlain(ribbon),
            ),
            // One bee, on the brim.
            createBall([0.62, 0.0, 0.2], 0.036, color(0xe0a020), 6),
            createBlock([0.62, 0.0, 0.2], [0.022, 0.06, 0.076], color(0x1c1612), [0, 0.4, 0]),
            createBlock([0.595, 0.04, 0.2], [0.04, 0.006, 0.11], color(0xd8dcd4), [0, 0.4, 0.3]),
        ],
        [],
    );
};

/** A long feather with a notched edge, as those of an ostrich that was in the rain: a shaft, and barbs that point along it. */
function createPlume(
    points: readonly Three[],
    wide: number,
    one: THREE.Color,
): THREE.BufferGeometry {
    const spine = new THREE.CatmullRomCurve3(points.map((at) => new THREE.Vector3(...at)));
    const barbs = 11;
    // It shows its flat side to whoever looks from ahead, and from above.
    const flat = new THREE.Vector3(0.6, 0.8, 0);
    const shaft = createLoft(
        Array.from({ length: 7 }, (_, index) => ({
            at: spine.getPointAt(index / 6).toArray(),
            size: [0.012 - index * 0.0012, 0.012 - index * 0.0012] as const,
        })),
        { sides: 4, start: 0, end: 0.02 },
    );
    const leaves = Array.from({ length: barbs }, (_, index) => {
        const part = 0.16 + (index / barbs) * 0.8;
        const [root, along] = [spine.getPointAt(part), spine.getTangentAt(part)];
        const aside = along.clone().cross(flat).normalize();
        const long = wide * (0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, part * 0.95)));
        return [-1, 1].map((side) => {
            const tip = root
                .clone()
                .addScaledVector(along, long * 1.5)
                .addScaledVector(aside, side * long * 0.8)
                .addScaledVector(flat, -0.03 - 0.02 * (index % 2));
            return createBlade(root.toArray(), tip.toArray(), long * 0.27, [0.6, 0.8, 0]);
        });
    }).flat();
    return mergeShapes([
        paintShape(shaft, paintPlain(darken(one, 0.6))),
        paintShape(
            mergeShapes(leaves),
            (_corner, normal) => paint.copy(one).multiplyScalar(0.95 + 0.2 * normal.y),
            0.08,
        ),
    ]);
}

/** Leather with a tall creased crown and a wide brim, drooping behind and turned up on the left, where three plumes are. */
const plumedHat: BuildWorn = ({ color: hex, trim = 0x7c2620 }, createMaterial) => {
    const [leather, ribbon, brass] = [color(hex), color(trim), color(0xb08d4c)];
    const columns = 20;
    /** 1 at the left, where it is turned up, and 0 from a quarter turn away from there. */
    const getTurnedUp = (around: number) => ramp(Math.cos(around - UP_AT), 0.35, 0.95);
    const UP_AT = -1.15;
    const brim =
        (part: number, lower = 0): Rim =>
        (around) => {
            const up = getTurnedUp(around);
            const behind = 1 - getFront(around);
            // It comes to a point ahead of the right shoulder, and to another behind.
            const point =
                0.08 * ramp(Math.cos(around - 0.95), 0.6, 1) +
                0.07 * ramp(Math.cos(around - 2.9), 0.5, 1);
            const wide = 0.15 + point;
            return [
                0.332 + getRoom(around) * (1 - part) + wide * part * (1 - 0.35 * up * part),
                -0.2 * part ** 1.5 * (0.5 + 0.5 * behind + 1.6 * point) * (1 - up) +
                    0.24 * up * part ** 1.4 -
                    lower,
            ];
        };
    /** Leaning back, with a crease from front to back. */
    const crown = (out: number, y: number, crease = 0): Rim => {
        return (around) => [out, y + 0.05 * Math.cos(around) - crease * Math.cos(around) ** 2];
    };
    const paintLeather: Paint = (corner, normal) => {
        const isEdge = Math.hypot(corner.x, corner.z) > 0.5;
        return paint
            .copy(leather)
            .multiplyScalar((isEdge ? 1.35 : 1) * (1 - 0.5 * ramp(normal.y, 0, -0.8)));
    };
    const root: Three = [0.16, 0.12, -0.33];
    const plumes = [
        createPlume(
            [root, [0.12, 0.38, -0.42], [-0.1, 0.5, -0.62], [-0.3, 0.52, -0.8]],
            0.13,
            color(0x74832f),
        ),
        createPlume(
            [root, [0.02, 0.27, -0.55], [-0.24, 0.33, -0.8], [-0.52, 0.24, -0.98]],
            0.15,
            color(0xd3c8b0),
        ),
        createPlume(
            [root, [0.1, 0.14, -0.58], [-0.02, 0.1, -0.82], [-0.2, -0.04, -0.98]],
            0.11,
            color(0xb23327),
        ),
    ];
    return buildPainted(
        createMaterial,
        [
            paintShape(
                createShell(
                    [
                        crown(0, 0.28),
                        crown(0.1, 0.32, 0.03),
                        crown(0.2, 0.31, 0.05),
                        crown(0.25, 0.25, 0.02),
                        roomy(0.29, 0.13),
                        brim(0),
                        ...[1, 2, 3, 4].map((row) => brim(row / 4)),
                        brim(0.985, 0.022),
                        brim(0.5, 0.022),
                        brim(0, 0.022),
                    ],
                    columns,
                ),
                paintLeather,
                0.06,
            ),
            paintShape(
                createShell([roomy(0.3, 0.125), roomy(0.34, 0.012)], columns),
                paintPlain(ribbon),
            ),
            putOn(createDisc(0.06, 0.05, brass, 8), UP_AT, [0.32, 0.1], 0.2),
            ...plumes,
        ],
        [],
    );
};

/** The parts of a head that hats can hide. */
export interface HeadParts {
    /** The face and all the hair, but not antlers. */
    all: THREE.Object3D;
    /** See `PersonPart`. */
    crest?: THREE.Object3D;
    /** Whether hats come so far down over this head that a wide one has no room for the crest either. */
    isDeep?: boolean;
    /** Hair that hangs loose, and how it hangs from under a hat that hides the crest. Without it, both are the same. */
    tail?: { loose: THREE.Object3D; tucked: THREE.Object3D };
}

/** What nobody sees of a head in a hat, as it is inside of it. */
type Hidden = 'nothing' | 'crest' | 'crestIfDeep' | 'head';

/** Shows a head as it is in hats that hide this much. */
export function hideUnderHat(parts: HeadParts | undefined, hidden: readonly Hidden[]): void {
    if (!parts) return;
    parts.all.visible = !hidden.includes('head');
    const isTucked =
        hidden.includes('crest') || (parts.isDeep === true && hidden.includes('crestIfDeep'));
    if (parts.crest) parts.crest.visible = !isTucked;
    if (!parts.tail) return;
    parts.tail.loose.visible = !isTucked;
    parts.tail.tucked.visible = isTucked;
}

/** How to build each hat, and what it hides. */
export const hatModels: Readonly<Record<HatName, { build: BuildWorn; hides: Hidden }>> = {
    headband: { build: headband, hides: 'nothing' },
    crown: { build: crown, hides: 'nothing' },
    pointedHat: { build: pointedHat, hides: 'crestIfDeep' },
    peakedCap: { build: peakedCap, hides: 'crest' },
    orrery: { build: orrery, hides: 'nothing' },
    divingHelmet: { build: divingHelmet, hides: 'head' },
    aviatorGoggles: { build: aviatorGoggles, hides: 'crest' },
    flatCap: { build: flatCap, hides: 'crest' },
    souwester: { build: souwester, hides: 'crest' },
    hardHat: { build: hardHat, hides: 'crest' },
    cyclingCap: { build: cyclingCap, hides: 'crest' },
    strawHat: { build: strawHat, hides: 'crest' },
    fascinator: { build: fascinator, hides: 'nothing' },
    weldingMask: { build: weldingMask, hides: 'head' },
    veiledHat: { build: veiledHat, hides: 'crest' },
    plumedHat: { build: plumedHat, hides: 'crest' },
};
