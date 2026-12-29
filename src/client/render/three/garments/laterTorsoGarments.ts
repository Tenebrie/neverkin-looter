import * as THREE from 'three/webgpu';
import {
    createKnob,
    createLoft,
    createUpright,
    paintShape,
    placeShape,
    ramp,
} from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import {
    BRASS,
    color,
    createBand,
    createBlock,
    createCollar,
    createSkirtRows,
    createTube,
    darken,
    FLAT,
    IRON,
    LEATHER,
    paintPlain,
} from './garmentShapes.ts';
import { createMantle, createMantleChain, createShoulderFeathers } from './featherMantle.ts';
import { coverArms, coverChest, createSleeves } from './torsoGarments.ts';

// Tops of the later outfits, see `HIGHER_LEVELS`. The first ones are in `torsoGarments.ts`.

type Three = readonly [number, number, number];

const paint = new THREE.Color();
const CREAM = color(0xc9bfa6);

/** A strip of cloth or metal through these points, lying flat on whatever `up` points away from. */
const createStrip = (points: readonly Three[], wide: number, up: Three, one: THREE.Color) =>
    paintShape(
        createLoft(
            points.map((at) => ({ at, size: [0.014, wide] as const })),
            { up, angles: FLAT, start: 0, end: 0 },
        ),
        paintPlain(one),
    );

/** Inside a sleeve, at the elbow, so that long gloves don't show there when it bends. */
const createElbow = (one: THREE.Color) =>
    paintShape(createKnob([0, -0.145, 0], 0.056), paintPlain(one));

/** Double-breasted wool down to the thighs, with piping, two rows of buttons and epaulettes. */
export function createUniformCoat({ main, trim }: Dyes): Garment {
    const sleeves = createSleeves(main, trim);
    const dark = darken(main, 0.6);
    // Where the front lies over, from the shoulders down to the waist.
    const edge = [
        [0.12, 0.505, 0.1],
        [0.156, 0.43, 0.105],
        [0.17, 0.36, 0.09],
        [0.147, 0.27, 0.068],
        [0.138, 0.15, 0.055],
    ] as const;
    const buttons = [
        [0.166, 0.42, 0.072],
        [0.176, 0.35, 0.062],
        [0.158, 0.275, 0.046],
        [0.145, 0.2, 0.038],
    ] as const;
    const mirror = ([x, y, z]: Three, side: number): Three => [x, y, z * side];
    return {
        slot: 'torso',
        cover: {
            ...coverArms(main),
            // The top of the shoulder comes up through the epaulette, as the button on it.
            upperArm: (corner, normal, middle) =>
                paintPlain(middle.y < -0.2 ? trim : main)(corner, normal, middle),
            chest: coverChest(main),
            hips: (_corner, _normal, middle) => (middle.y > 0 ? paint.copy(main) : undefined),
        },
        add: {
            chest: [
                createTube(
                    [
                        [0.13, 0, 0.13, 0.127, 0.158],
                        [0.27, 0, 0.138, 0.128, 0.163],
                        [0.37, 0.005, 0.163, 0.14, 0.195],
                        [0.47, 0, 0.145, 0.138, 0.218],
                        [0.52, 0, 0.115, 0.115, 0.19],
                        [0.56, 0, 0.08, 0.085, 0.11],
                    ],
                    10,
                    paintPlain(main),
                ),
                ...[-1, 1].flatMap((side) => [
                    createStrip(
                        edge.map((at) => mirror(at, side)),
                        0.011,
                        [1, 0.2, 0],
                        CREAM,
                    ),
                    ...buttons.map((at) =>
                        placeShape(
                            paintShape(
                                createLoft(
                                    [
                                        { at: [-0.01, 0, 0], size: [0.018, 0.018] },
                                        { at: [0.012, 0, 0], size: [0.013, 0.013] },
                                    ],
                                    { sides: 6, start: 0, end: 0.004 },
                                ),
                                paintPlain(trim),
                            ),
                            mirror(at, side),
                        ),
                    ),
                    // A stiff board on the shoulder, with a fringe where it ends.
                    createBlock([0, 0.582, side * 0.185], [0.1, 0.022, 0.145], trim, [
                        side * 0.3,
                        0,
                        0,
                    ]),
                    createTube(
                        [
                            [-0.05, 0, 0.066, 0.066, 0.03],
                            [0, 0, 0.056, 0.056, 0.028],
                        ],
                        8,
                        (corner, normal, middle) =>
                            paintPlain(Math.round(middle.x / 0.02) % 2 ? trim : darken(trim, 0.7))(
                                corner,
                                normal,
                                middle,
                            ),
                        { start: 0, end: 0.008 },
                    )
                        .rotateX(-side * 0.25)
                        .translate(0, 0.56, side * 0.268),
                ]),
            ],
            ...sleeves,
            lowerArm: [...sleeves.lowerArm, createElbow(main)],
        },
        cape: {
            add: [
                // It stands up straight, closed to the chin.
                createTube(
                    [
                        [0.53, 0, 0.09, 0.094, 0.115],
                        [0.61, 0, 0.082, 0.09, 0.094],
                    ],
                    10,
                    paintPlain(main),
                    { end: -0.03 },
                ),
                createBand(0.612, 0.014, [0.087, 0.095, 0.099], CREAM),
            ],
        },
        cloth: [
            {
                ...{ from: 0.12, to: Math.PI * 2 - 0.12, columns: 16 },
                rows: createSkirtRows(0.4, 0.09, 0.02),
                stiffness: 1.7,
                legRoom: 0.125,
                paint(column, row, isInside) {
                    if (isInside) return paint.copy(dark).multiplyScalar(0.7);
                    if (row === 5) return CREAM;
                    // Pockets with a flap over them.
                    const isPocket = column === 2 || column === 3 || column === 11 || column === 12;
                    if (isPocket && row === 1) return paint.copy(main).multiplyScalar(1.9);
                    return paint.copy(main).multiplyScalar(isPocket && row === 2 ? 0.6 : 0.95);
                },
            },
        ],
    };
}

/** Stars on the capelet: how far around from the front, how high, how large, and in which light. */
const STARS = [
    [0.55, 0.38, 0.024, 2],
    [0.95, 0.47, 0.03, 0],
    [1.25, 0.36, 0.02, 1],
    [1.6, 0.44, 0.038, 2],
    [1.95, 0.37, 0.022, 0],
    [2.3, 0.49, 0.024, 1],
    [2.6, 0.4, 0.034, 0],
    [3.0, 0.35, 0.02, 1],
    [3.2, 0.46, 0.042, 2],
    [3.6, 0.38, 0.024, 1],
    [3.95, 0.48, 0.028, 0],
    [4.25, 0.37, 0.034, 1],
    [4.65, 0.45, 0.024, 2],
    [5.0, 0.36, 0.036, 0],
    [5.35, 0.47, 0.022, 1],
    [5.75, 0.38, 0.026, 0],
] as const;
/** The same as those of the skirt that goes with it. */
const STARLIGHT = [0xeaf0ff, 0xbcd4ff, 0xffdf9e] as const;

/** A flat star with four points, the longest up and down, that looks along z. */
function createStar(size: number, light: number): THREE.BufferGeometry {
    const corners = [1, 0.22, 0.62, 0.22, 1, 0.22, 0.62, 0.22].map((far, index) => {
        const angle = (index / 8) * Math.PI * 2;
        return [Math.sin(angle) * far * size, Math.cos(angle) * far * size, 0] as const;
    });
    const points = corners.flatMap((corner, index) => [
        ...[0, 0, 0],
        ...(corners[(index + 1) % corners.length] ?? corner),
        ...corner,
    ]);
    const star = new THREE.BufferGeometry();
    star.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    return paintShape(star, () => paint.setHex(light), 0);
}

/** A fitted velvet bodice, under a capelet full of stars that is held by a crescent moon. */
export function createStarMantle({ main, trim }: Dyes): Garment {
    const deep = darken(main, 0.62);
    /** Up along the capelet, and how far it reaches at each height. */
    const rings = [
        [0.315, -0.01, 0.205, 0.215, 0.345],
        [0.4, -0.01, 0.187, 0.197, 0.325],
        [0.48, -0.008, 0.155, 0.168, 0.292],
        [0.545, -0.005, 0.118, 0.135, 0.236],
        [0.585, 0, 0.074, 0.088, 0.1],
    ] as const;
    /** A spot on it. */
    const reach = (around: number, y: number): Three => {
        const next = rings.findIndex(([height]) => height >= y);
        const [low, high] = [rings[Math.max(0, next - 1)] ?? rings[0], rings[next] ?? rings[0]];
        const part = high === low ? 0 : (y - low[0]) / (high[0] - low[0]);
        const mix = (index: 1 | 2 | 3 | 4) => low[index] + (high[index] - low[index]) * part;
        const cos = Math.cos(around);
        return [mix(1) + cos * mix(cos > 0 ? 2 : 3), y, Math.sin(around) * mix(4)];
    };
    const star = (around: number, y: number, size: number, light: number) => {
        const [spot, above, beside] = [
            reach(around, y),
            reach(around, y + 0.01),
            reach(around + 0.05, y),
        ].map((at) => new THREE.Vector3(...at)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
        const up = above.sub(spot).normalize();
        const out = up.clone().cross(beside.sub(spot)).normalize();
        const aside = up.clone().cross(out);
        spot.addScaledVector(out, 0.006);
        return createStar(size, light).applyMatrix4(
            new THREE.Matrix4().makeBasis(aside, up, out).setPosition(spot),
        );
    };
    const moon = createLoft(
        Array.from({ length: 7 }, (_, index) => {
            const angle = Math.PI * (0.8 + (index / 6) * 1.4);
            return {
                at: [0, Math.sin(angle) * 0.036, Math.cos(angle) * 0.036] as const,
                size: [0.01, 0.003 + 0.014 * Math.sin((index / 6) * Math.PI)] as const,
            };
        }),
        { up: [1, 0, 0], sides: 4, start: 0.006, end: 0.006 },
    );
    return {
        slot: 'torso',
        bares: ['upperArm', 'lowerArm'],
        cover: {
            chest: coverChest(main),
            // Where a raised shoulder comes through the capelet, it is as dark.
            upperArm: (_corner, _normal, middle) =>
                middle.y < -0.06 ? paint.copy(main) : undefined,
            hips: (_corner, _normal, middle) => (middle.y > 0.05 ? paint.copy(main) : undefined),
        },
        add: {
            chest: [
                createTube(
                    [
                        [0.12, 0, 0.13, 0.125, 0.154],
                        [0.26, 0, 0.12, 0.112, 0.145],
                        [0.36, 0.01, 0.152, 0.125, 0.176],
                        [0.44, 0.005, 0.146, 0.13, 0.19],
                    ],
                    10,
                    paintPlain(main),
                ),
                createStrip(
                    [
                        [0.15, 0.36, 0],
                        [0.128, 0.26, 0],
                        [0.137, 0.12, 0],
                    ],
                    0.012,
                    [1, 0, 0],
                    trim,
                ),
            ],
        },
        cape: {
            add: [
                paintShape(createUpright(rings, 16, {}), (corner, normal, middle) => {
                    // Soft folds, darker towards the shoulders' other side.
                    const fold = Math.cos(Math.atan2(middle.z, middle.x) * 8) > 0 ? 1.12 : 0.88;
                    return paint
                        .copy(main)
                        .lerp(deep, ramp(corner.y, 0.42, 0.56))
                        .multiplyScalar(fold * (1 - 0.4 * ramp(normal.y, 0, -0.9)));
                }),
                // Its underside, which arms and the bodice are seen against.
                paintShape(
                    createUpright(
                        [
                            [0.318, -0.01, 0.2, 0.21, 0.34],
                            [0.32, -0.01, 0.2, 0.21, 0.34],
                        ],
                        16,
                        { start: -0.09 },
                    ),
                    () => paint.copy(deep).multiplyScalar(0.7),
                ),
                createBand(0.318, 0.022, [0.21, 0.22, 0.351], trim, 16).translate(-0.01, 0, 0),
                createBand(0.585, 0.022, [0.08, 0.093, 0.106], trim, 12),
                paintShape(moon, paintPlain(darken(trim, 1.25))).translate(0.142, 0.5, 0),
            ],
            shine: STARS.map(([around, y, size, light]) => star(around, y, size, STARLIGHT[light])),
        },
    };
}

/** Canvas that stands off the body, under a collar of copper that a helmet can be bolted to. */
export function createDivingSuit({ main, trim }: Dyes): Garment {
    const rubber = color(0x2f2b28);
    const [canvas, metal] = [paintPlain(main, 0.45), paintPlain(trim, 0.4)];
    const bolts = Array.from({ length: 8 }, (_, index) => {
        const around = ((index + 0.5) / 8) * Math.PI * 2;
        const [ahead, aside] = [Math.cos(around), Math.sin(around)];
        return paintShape(createKnob([0, 0, 0], 0.014, 0.014, 5), paintPlain(BRASS)).translate(
            ahead * 0.142,
            0.535,
            aside * 0.192,
        );
    });
    const sleeve = (rings: Parameters<typeof createTube>[0]) =>
        createTube(rings, 8, canvas, { start: 0.03, end: 0 });
    return {
        slot: 'torso',
        cover: {
            ...coverArms(main),
            chest: coverChest(main),
            hips: (_corner, _normal, middle) => (middle.y > 0 ? paint.copy(main) : undefined),
        },
        add: {
            hips: [
                createTube(
                    [
                        [0.0, 0, 0.15, 0.158, 0.198],
                        [0.06, 0, 0.17, 0.172, 0.21],
                        [0.15, 0, 0.14, 0.137, 0.168],
                    ],
                    10,
                    canvas,
                    { start: 0 },
                ),
            ],
            chest: [
                // It folds over itself where it is tied.
                createTube(
                    [
                        [0.14, 0, 0.14, 0.137, 0.168],
                        [0.2, 0, 0.168, 0.16, 0.196],
                        [0.27, 0, 0.155, 0.148, 0.184],
                        [0.34, 0.005, 0.182, 0.165, 0.214],
                        [0.45, 0, 0.165, 0.158, 0.225],
                        [0.52, 0, 0.12, 0.12, 0.19],
                    ],
                    10,
                    canvas,
                ),
                createBlock([0.186, 0.405, 0], [0.02, 0.07, 0.1], rubber, [0, 0, 0.05]),
                createBlock([0.196, 0.405, 0], [0.014, 0.034, 0.05], BRASS, [0, 0, 0.05]),
            ],
            upperArm: [
                sleeve([
                    [-0.17, 0, 0.074, 0.074, 0.072],
                    [-0.05, 0, 0.082, 0.08, 0.078],
                    [0.02, 0, 0.068, 0.068, 0.066],
                    [0.09, 0, 0.078, 0.078, 0.074],
                    [0.16, 0, 0.062, 0.062, 0.06],
                ]),
            ],
            lowerArm: [
                createElbow(main),
                sleeve([
                    [-0.15, 0, 0.062, 0.062, 0.06],
                    [-0.07, 0, 0.076, 0.076, 0.072],
                    [0.01, 0, 0.062, 0.062, 0.06],
                    [0.07, 0, 0.068, 0.068, 0.064],
                    [0.1, 0, 0.05, 0.05, 0.048],
                ]),
                createBand(0.095, 0.036, [0.06, 0.06, 0.057], rubber, 8),
            ],
        },
        cape: {
            add: [
                // The collar: a plate over the shoulders, a rim with bolts, and the ring for the helmet.
                createTube(
                    [
                        [0.44, 0, 0.19, 0.182, 0.236],
                        [0.475, 0, 0.186, 0.178, 0.232],
                        [0.53, 0, 0.155, 0.15, 0.2],
                        [0.555, 0, 0.125, 0.125, 0.15],
                        [0.6, 0, 0.115, 0.115, 0.125],
                    ],
                    12,
                    metal,
                    { start: -0.02 },
                ),
                createTube(
                    [
                        [0.592, 0, 0.13, 0.13, 0.14],
                        [0.622, 0, 0.13, 0.13, 0.14],
                        [0.628, 0, 0.105, 0.105, 0.112],
                    ],
                    12,
                    paintPlain(darken(trim, 0.8)),
                    { end: -0.03 },
                ),
                ...bolts,
            ],
        },
    };
}

/** Short and full, zipped at a slant, with a collar of sheepskin as wide as the shoulders. */
export function createFlightJacket({ main, trim }: Dyes): Garment {
    const leather = paintPlain(main, 0.4);
    const fleece = paintPlain(trim, 0.35);
    // From one side of the zip around the neck to the other.
    const collar = createLoft(
        [-2.75, -2.2, -1.5, -0.75, 0, 0.75, 1.5, 2.2, 2.75].map((around) => {
            const front = ramp(Math.abs(around), 1.4, 2.75);
            const [x, z] = [-Math.cos(around), Math.sin(around)];
            return {
                at: [
                    x * (0.105 + 0.03 * front),
                    0.585 - 0.13 * front,
                    z * (0.135 + 0.06 * front),
                ] as const,
                size: [0.055 - 0.025 * front, 0.07 - 0.022 * front] as const,
            };
        }),
        { up: [0, 1, 0], sides: 7, start: 0.02, end: 0.02 },
    );
    const gauge = (radius: number, thick: number, one: THREE.Color) =>
        paintShape(
            createLoft(
                [
                    { at: [0, 0, 0], size: [radius, radius] },
                    { at: [thick, 0, 0], size: [radius * 0.9, radius * 0.9] },
                ],
                { sides: 8, start: 0, end: 0 },
            ),
            paintPlain(one),
        );
    const onChest = (shape: THREE.BufferGeometry) =>
        placeShape(shape, [0.163, 0.36, -0.095], [0, 0.38, 0]);
    return {
        slot: 'torso',
        cover: { ...coverArms(main), chest: coverChest(main) },
        add: {
            chest: [
                createTube(
                    [
                        [0.115, 0, 0.145, 0.142, 0.173],
                        [0.15, 0, 0.14, 0.137, 0.168],
                        [0.2, 0, 0.168, 0.162, 0.2],
                        [0.3, 0, 0.172, 0.16, 0.204],
                        [0.4, 0.005, 0.172, 0.155, 0.212],
                        [0.47, 0, 0.15, 0.145, 0.222],
                        [0.52, 0, 0.118, 0.118, 0.19],
                        [0.56, 0, 0.08, 0.085, 0.11],
                    ],
                    10,
                    leather,
                ),
                createTube(
                    [
                        [0.095, 0, 0.145, 0.142, 0.174],
                        [0.115, 0, 0.162, 0.158, 0.19],
                        [0.145, 0, 0.15, 0.146, 0.178],
                    ],
                    10,
                    fleece,
                    { start: 0, end: 0 },
                ),
                createStrip(
                    [
                        [0.152, 0.45, 0.085],
                        [0.177, 0.39, 0.062],
                        [0.177, 0.29, 0.03],
                        [0.172, 0.2, 0.005],
                        [0.15, 0.15, -0.008],
                    ],
                    0.011,
                    [1, 0.1, 0.2],
                    BRASS,
                ),
                onChest(gauge(0.046, 0.022, BRASS)),
                onChest(gauge(0.034, 0.004, CREAM).translate(0.022, 0, 0)),
                onChest(
                    createBlock([0.028, 0.006, 0], [0.004, 0.026, 0.006], LEATHER, [0.6, 0, 0]),
                ),
            ],
            upperArm: [
                createTube(
                    [
                        [-0.17, 0, 0.072, 0.072, 0.07],
                        [-0.04, 0, 0.076, 0.074, 0.074],
                        [0.15, 0, 0.062, 0.062, 0.062],
                    ],
                    7,
                    leather,
                    { start: 0.03, end: 0.03 },
                ),
            ],
            lowerArm: [
                createElbow(main),
                createTube(
                    [
                        [-0.15, 0, 0.062, 0.062, 0.062],
                        [0.0, 0, 0.067, 0.067, 0.064],
                        [0.08, 0, 0.052, 0.052, 0.05],
                    ],
                    7,
                    leather,
                    { start: 0.03, end: 0 },
                ),
                createTube(
                    [
                        [0.06, 0, 0.056, 0.056, 0.054],
                        [0.085, 0, 0.069, 0.069, 0.066],
                        [0.115, 0, 0.06, 0.06, 0.056],
                    ],
                    8,
                    fleece,
                    { start: 0, end: 0 },
                ),
            ],
        },
        cape: { add: [paintShape(collar, fleece, 0.07)] },
    };
}

/** Heavy leather that opens over a second layer: an apron, held up by straps with rings, down to the knees. */
export function createApronCoat({ main, trim }: Dyes): Garment {
    const [dark, ember] = [darken(main, 0.6), color(0xc4591c)];
    return {
        slot: 'torso',
        cover: {
            ...coverArms(main),
            chest: coverChest(main),
            hips: (_corner, _normal, middle) => (middle.y > 0 ? paint.copy(main) : undefined),
        },
        add: {
            chest: [
                createTube(
                    [
                        [0.13, 0, 0.134, 0.13, 0.162],
                        [0.27, 0, 0.144, 0.134, 0.17],
                        [0.38, 0.005, 0.164, 0.142, 0.197],
                        [0.47, 0, 0.146, 0.14, 0.218],
                        [0.52, 0, 0.115, 0.115, 0.19],
                        [0.56, 0, 0.08, 0.085, 0.11],
                    ],
                    10,
                    paintPlain(main, 0.4),
                ),
                // The bib, which bends over the chest.
                paintShape(
                    createLoft(
                        [
                            { at: [0.152, 0.14, 0], size: [0.012, 0.115] },
                            { at: [0.16, 0.27, 0], size: [0.012, 0.112] },
                            { at: [0.178, 0.38, 0], size: [0.012, 0.1] },
                            { at: [0.158, 0.47, 0], size: [0.012, 0.078] },
                        ],
                        { up: [1, 0, 0], angles: FLAT, start: 0, end: 0 },
                    ),
                    paintPlain(trim),
                ),
                ...[-1, 1].flatMap((side) => [
                    createStrip(
                        [
                            [0.162, 0.47, side * 0.066],
                            [0.13, 0.54, side * 0.088],
                            [0.03, 0.59, side * 0.105],
                        ],
                        0.018,
                        [1, 0.6, 0],
                        darken(trim, 0.7),
                    ),
                    createBlock(
                        [0.17, 0.465, side * 0.066],
                        [0.018, 0.045, 0.045],
                        IRON,
                        [0.785, 0, 0],
                    ),
                ]),
                createBand(0.175, 0.04, [0.166, 0.142, 0.178], darken(trim, 0.6)),
                createBlock([0.168, 0.175, 0], [0.018, 0.056, 0.06], IRON),
            ],
            ...createSleeves(main, trim),
        },
        cape: { add: createCollar(0.12, main, dark) },
        cloth: [
            {
                ...{ from: 0.62, to: Math.PI * 2 - 0.62, columns: 12 },
                rows: createSkirtRows(0.42, 0.12, 0.022),
                stiffness: 1.8,
                legRoom: 0.125,
                // Scorched along the hem, with a few holes that still glow.
                paint: (column, row, isInside) =>
                    !isInside && row === 4 && column % 4 === 1
                        ? paint.copy(ember)
                        : paint
                              .copy(row > 3 ? dark : main)
                              .multiplyScalar(isInside ? 0.5 : 1 - 0.03 * row),
            },
            {
                ...{ from: -0.7, to: 0.7, columns: 4 },
                rows: createSkirtRows(0.56, 0.05, 0.034),
                stiffness: 2,
                legRoom: 0.135,
                paint: (_column, row, isInside) =>
                    paint
                        .copy(trim)
                        .multiplyScalar((isInside ? 0.5 : 1) * (row > 4 ? 0.62 : 1 - 0.03 * row)),
            },
        ],
    };
}

/** Quilted canvas, wide at the sleeves and the hem, closed at a slant, with patches of another colour. */
export function createQuiltedCoat({ main, trim }: Dyes): Garment {
    const [seam, comb] = [darken(main, 0.78), darken(trim, 0.7)];
    /** A cell of a honeycomb on something, with a darker rim. */
    const createCell = (at: Three, radius: number, turn: Three) =>
        [
            { size: radius, thick: 0.012, one: comb },
            { size: radius * 0.74, thick: 0.017, one: trim },
        ].map(({ size, thick, one }) =>
            placeShape(
                paintShape(
                    createLoft(
                        [
                            { at: [-0.01, 0, 0], size: [size, size] },
                            { at: [thick, 0, 0], size: [size, size] },
                        ],
                        { sides: 6, start: 0, end: 0 },
                    ),
                    paintPlain(one),
                ),
                at,
                turn,
            ),
        );
    return {
        slot: 'torso',
        cover: {
            ...coverArms(main),
            chest: coverChest(main),
            hips: (_corner, _normal, middle) => (middle.y > 0 ? paint.copy(main) : undefined),
        },
        add: {
            chest: [
                createTube(
                    [
                        [0.13, 0, 0.134, 0.13, 0.162],
                        [0.25, 0, 0.158, 0.15, 0.185],
                        [0.38, 0.005, 0.17, 0.15, 0.204],
                        [0.47, 0, 0.148, 0.142, 0.22],
                        [0.52, 0, 0.115, 0.115, 0.19],
                        [0.56, 0, 0.08, 0.085, 0.11],
                    ],
                    10,
                    paintPlain(main),
                ),
                createStrip(
                    [
                        [0.125, 0.52, 0.075],
                        [0.17, 0.43, 0.05],
                        [0.182, 0.34, 0.005],
                        [0.166, 0.24, -0.05],
                        [0.138, 0.14, -0.085],
                    ],
                    0.014,
                    [1, 0.1, 0],
                    trim,
                ),
                // Up the shoulder, as if the swarm had started to build there.
                ...createCell([0.158, 0.41, -0.09], 0.045, [0, 0.4, 0]),
                ...createCell([0.135, 0.47, -0.13], 0.04, [0, 0.5, 0.45]),
                ...createCell([0.158, 0.335, -0.115], 0.036, [0, 0.5, 0]),
            ],
            upperArm: createSleeves(main, trim).upperArm,
            lowerArm: [
                createElbow(main),
                createTube(
                    [
                        [-0.15, 0, 0.06, 0.06, 0.06],
                        [-0.02, 0, 0.074, 0.074, 0.07],
                        [0.07, 0, 0.098, 0.098, 0.09],
                    ],
                    8,
                    paintPlain(main),
                    { start: 0.03, end: 0 },
                ),
                createBand(0.068, 0.022, [0.101, 0.101, 0.093], trim, 8),
            ],
        },
        cape: { add: createCollar(0.1, main, seam) },
        cloth: [
            {
                ...{ from: 0, to: Math.PI * 2, columns: 15 },
                rows: createSkirtRows(0.42, 0.13, 0.022),
                stiffness: 1.5,
                legRoom: 0.125,
                paint(column, row, isInside) {
                    if (isInside) return paint.copy(main).multiplyScalar(0.5);
                    // The hem, and two patches that reach up from it.
                    const isPatch = (column % 7 === 2 && row > 1) || (column % 7 === 3 && row > 2);
                    if (row === 5) return paint.copy(trim);
                    if (isPatch) return paint.copy(row % 2 ? trim : comb);
                    return paint.copy(main).multiplyScalar(column % 2 ? 1 : 0.9);
                },
            },
        ],
    };
}

/** Fitted wool with wide sleeves, open below the waist in long tails, under a mantle of feathers. */
export function createFeatheredCoat({ main, trim }: Dyes): Garment {
    const [dark, silk] = [darken(main, 0.55), color(0xd8cfba)];
    const mended = trim.clone().lerp(color(0x55504e), 0.35);
    const wool = paintPlain(main, 0.4);
    /** Where the front lies over, from the shoulder on her left to the waist on her right. */
    const edge = [
        [0.128, 0.505, -0.092],
        [0.166, 0.43, -0.07],
        [0.18, 0.36, -0.036],
        [0.16, 0.27, 0.008],
        [0.146, 0.15, 0.03],
    ] as const;
    const buttons = [0.4, 0.34, 0.28, 0.22];
    const LONG = 0.68;
    /** One tail, from close to the front to the middle of the back. */
    const createTail = (side: 1 | -1) => {
        const [front, back] = [0.72, Math.PI - 0.05];
        return {
            from: side > 0 ? front : Math.PI * 2 - back,
            to: side > 0 ? back : Math.PI * 2 - front,
            columns: 9,
            // Close over the hips, where others wear petals over it, and wide at the hem.
            rows: createSkirtRows(LONG, 0.1, 0.022).map((row) => {
                const more = 0.13 * ((0.15 - row.y) / LONG) ** 2.2;
                return {
                    ...{ y: row.y, front: row.front + more },
                    ...{ back: row.back + more, side: row.side + more },
                };
            }),
            // In a point at both of its ends.
            hem: (around: number) => {
                const away = Math.abs(Math.atan2(Math.sin(around), Math.cos(around)));
                const share = (away - front) / (back - front);
                return 0.19 * Math.abs(share * 2 - 1) ** 1.5 - 0.07;
            },
            stiffness: 1.5,
            // Over breeches, which are wide there.
            legRoom: 0.17,
            paint(column: number, row: number, isInside: boolean) {
                /** From the front to the back, on both sides. */
                const across = side > 0 ? column : 7 - column;
                if (isInside) return paint.copy(trim).multiplyScalar(0.55);
                // The facing along the front, and what was mended at the hem.
                if (across === 0) return paint.copy(row > 3 ? mended : dark);
                if (row > 3 && (across === 1 || across === 7)) return paint.copy(mended);
                return paint.copy(main).multiplyScalar(across % 2 ? 1.12 : 0.6);
            },
        };
    };
    return {
        slot: 'torso',
        cover: {
            ...coverArms(main),
            chest: coverChest(main),
            hips: (_corner, _normal, middle) => (middle.y > 0.12 ? paint.copy(main) : undefined),
            lowerArm: (_corner, _normal, middle) =>
                middle.y < 0.08 ? paint.copy(trim) : undefined,
        },
        add: {
            chest: [
                createTube(
                    [
                        [0.13, 0, 0.134, 0.13, 0.162],
                        [0.26, 0, 0.138, 0.13, 0.164],
                        [0.37, 0.005, 0.166, 0.14, 0.195],
                        [0.47, 0, 0.146, 0.138, 0.216],
                        [0.52, 0, 0.115, 0.115, 0.19],
                        [0.56, 0, 0.08, 0.085, 0.11],
                    ],
                    10,
                    wool,
                ),
                // The cravat, which falls out of the collar.
                paintShape(
                    createLoft(
                        [
                            { at: [0.086, 0.575, 0], size: [0.024, 0.05] },
                            { at: [0.12, 0.525, 0.004], size: [0.03, 0.058] },
                            { at: [0.158, 0.45, 0.012], size: [0.026, 0.056] },
                            { at: [0.178, 0.375, 0.016], size: [0.016, 0.024] },
                        ],
                        { up: [1, 0.2, 0], sides: 6, start: 0, end: 0.02 },
                    ),
                    paintPlain(silk),
                    0.09,
                ),
                createStrip(edge, 0.018, [1, 0.2, 0], trim),
                // The lapel on the other side.
                createStrip(
                    [
                        [0.128, 0.505, 0.092],
                        [0.17, 0.43, 0.078],
                        [0.183, 0.35, 0.046],
                        [0.172, 0.31, 0.02],
                    ],
                    0.024,
                    [1, 0.2, 0],
                    dark,
                ),
                ...buttons.flatMap((y, index) =>
                    [-0.088, 0.062].map((z) =>
                        createBlock(
                            [0.16 - Math.abs(y - 0.36) * 0.16, y, z + index * 0.006],
                            [0.022, 0.024, 0.024],
                            BRASS,
                            [0.785, 0, 0],
                        ),
                    ),
                ),
            ],
            upperArm: [
                // Fullest right above the elbow, where it is gathered.
                createTube(
                    [
                        [-0.17, 0, 0.068, 0.068, 0.066],
                        [-0.06, 0, 0.078, 0.076, 0.076],
                        [0.06, 0, 0.1, 0.1, 0.096],
                        [0.115, 0, 0.096, 0.096, 0.092],
                        [0.15, 0, 0.056, 0.056, 0.056],
                    ],
                    8,
                    wool,
                    { start: 0.03, end: 0.02 },
                ),
            ],
            lowerArm: [
                createElbow(trim),
                createTube(
                    [
                        [-0.15, 0, 0.058, 0.058, 0.058],
                        [0.0, 0, 0.054, 0.054, 0.052],
                        [0.1, 0, 0.048, 0.048, 0.046],
                    ],
                    7,
                    paintPlain(trim),
                    { start: 0.03, end: 0 },
                ),
            ],
            leftUpperArm: createShoulderFeathers(trim, 'left'),
            rightUpperArm: createShoulderFeathers(trim, 'right'),
        },
        cape: {
            add: [
                ...createCollar(0.09, main, dark),
                ...createMantle(trim),
                ...createMantleChain(BRASS),
            ],
        },
        cloth: [createTail(1), createTail(-1)],
    };
}
