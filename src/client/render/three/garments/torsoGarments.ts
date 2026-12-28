import * as THREE from 'three/webgpu';
import { createLoft, createUpright, mute, paintShape, placeShape, ramp } from '../loftShapes.ts';
import type { Cover, Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import {
    BRASS,
    color,
    COPPER,
    createBand,
    createBlock,
    createCollar,
    createSkirtRows,
    createTube,
    darken,
    FLAT,
    IRON,
    paintPlain,
} from './garmentShapes.ts';

const paint = new THREE.Color();

/** A cape over the shoulders, a laced bodice, and sleeves that open wide at the wrist. */
export function createCapedBodice({ main, trim }: Dyes): Garment {
    const dark = darken(main, 0.6);
    const [lining, blouse] = [color(0x74434f), color(0xcfc2ae)];
    const inkColor = darken(main, 0.35);
    const sleeves: Cover = () => paint.copy(main);
    const cape = createUpright(
        [
            [0.4, -0.02, 0.17, 0.2, 0.3],
            [0.46, -0.015, 0.15, 0.175, 0.275],
            [0.53, -0.01, 0.115, 0.135, 0.215],
            [0.575, 0, 0.075, 0.09, 0.11],
        ],
        11,
        { start: 0, end: 0 },
    );
    const clasp = createLoft(
        [
            { at: [0.105, 0.5, 0], size: [0.032, 0.032] },
            { at: [0.135, 0.5, 0], size: [0.026, 0.026] },
        ],
        { sides: 6, start: 0, end: 0.012 },
    );
    // Crossed over the blouse, down to the waist.
    const laces = [
        [0.148, 0.36],
        [0.146, 0.415],
        [0.13, 0.47],
    ].flatMap(([x = 0, y = 0]) =>
        [-1, 1].map((side) =>
            paintShape(
                createLoft(
                    [-1, 1].map((end) => ({
                        at: [x, y + end * 0.024, end * side * 0.05] as const,
                        size: [0.006, 0.006] as const,
                    })),
                    { up: [1, 0, 0], sides: 3 },
                ),
                paintPlain(trim),
            ),
        ),
    );
    const sleeve = createUpright(
        [
            [-0.16, 0, 0.054, 0.054, 0.054],
            [-0.02, 0, 0.062, 0.062, 0.06],
            [0.07, 0, 0.09, 0.085, 0.08],
            [0.115, 0, 0.118, 0.11, 0.1],
        ],
        8,
        { start: 0.045 },
    );
    // What one sees of its lining, looking in from the hand.
    const inside = createUpright(
        [
            [0.122, 0, 0.115, 0.107, 0.097],
            [0.124, 0, 0.115, 0.107, 0.097],
        ],
        8,
        { end: -0.05 },
    );
    return {
        slot: 'torso',
        cover: {
            chest(_corner, normal, middle) {
                if (middle.y > 0.57) return undefined;
                // Laced over a pale blouse.
                const isOpen = normal.x > 0.75 && Math.abs(middle.z) < 0.07 && middle.y > 0.3;
                return paint
                    .copy(isOpen ? blouse : inkColor)
                    .multiplyScalar(1 - 0.3 * ramp(Math.abs(normal.z), 0.5, 0.9));
            },
            hips: (_corner, _normal, middle) =>
                middle.y > 0.05 ? paint.copy(inkColor) : undefined,
            upperArm: sleeves,
            lowerArm: (_corner, _normal, middle) => (middle.y < 0.1 ? paint.copy(main) : undefined),
        },
        cape: {
            add: [
                paintShape(cape, (corner, normal) =>
                    paint
                        .copy(main)
                        .lerp(dark, ramp(corner.y, 0.52, 0.4) * 0.6)
                        .multiplyScalar(1 - 0.5 * ramp(normal.y, -0.2, -0.9)),
                ),
                createBand(0.4, 0.016, [0.173, 0.204, 0.305], trim, 11).translate(-0.02, 0, 0),
                ...createCollar(0.15, main, lining),
                paintShape(clasp, paintPlain(trim)),
            ],
            instead: laces,
        },
        add: {
            lowerArm: [
                paintShape(sleeve, (corner, normal) =>
                    paint
                        .copy(main)
                        .lerp(dark, ramp(corner.y, 0, 0.12) * 0.6)
                        .multiplyScalar(1 - 0.2 * ramp(normal.y, 0, -0.9)),
                ),
                createTube(
                    [
                        [0.108, 0, 0.12, 0.112, 0.102],
                        [0.122, 0, 0.121, 0.113, 0.103],
                    ],
                    8,
                    paintPlain(trim),
                    { start: 0 },
                ),
                paintShape(inside, () => paint.copy(lining).multiplyScalar(0.6)),
            ],
        },
    };
}

/** Rolls of padding, one above the other, without sleeves. */
function createPadding(main: THREE.Color): THREE.BufferGeometry {
    const rings = [0.16, 0.235, 0.31, 0.385, 0.455].flatMap((y, index, all) => {
        // The outline of a chest, from the waist up to the shoulders.
        const [front, back, side] = [
            [0.125, 0.12, 0.15],
            [0.135, 0.128, 0.158],
            [0.155, 0.138, 0.18],
            [0.16, 0.142, 0.196],
            [0.145, 0.138, 0.195],
        ][index] as [number, number, number];
        const next = all[index + 1] ?? 0.515;
        const puff = 0.016;
        return [
            [y, 0, front, back, side],
            [y + (next - y) * 0.5, 0, front + puff, back + puff, side + puff],
        ] as const;
    });
    return createTube(
        [...rings, [0.515, 0, 0.115, 0.12, 0.17], [0.55, 0, 0.085, 0.09, 0.12]],
        12,
        (_corner, normal) =>
            // Darker in the seams between the rolls.
            paint.copy(main).multiplyScalar(0.8 + 0.25 * normal.y),
        { start: 0, end: 0 },
    );
}

export const coverChest =
    (one: THREE.Color): Cover =>
    (_corner, _normal, middle) =>
        // Up to where the neck starts, because broad shoulders come through a little.
        middle.y < 0.57 ? paint.copy(one) : undefined;

/** Quilted, with a zip that is held shut by a pin, and patches. */
export const createVest = ({ main, trim }: Dyes): Garment => ({
    slot: 'torso',
    cover: { chest: coverChest(main) },
    add: {
        chest: [
            createPadding(main),
            createBlock([0.158, 0.34, 0], [0.03, 0.36, 0.018], IRON, [0, 0, -0.06]),
            createBlock([0.145, 0.27, 0.075], [0.02, 0.085, 0.075], trim, [0.12, -0.3, 0]),
            createBlock([-0.15, 0.38, -0.06], [0.02, 0.1, 0.09], trim, [-0.1, 0.25, 0]),
        ],
    },
});

/** The same, wired: copper coils sewn onto it, some of which glow. */
export function createWiredVest({ main, trim }: Dyes): Garment {
    const coil = (x: number, y: number, z: number, turn: number, one: THREE.Color, thick = 0.021) =>
        createTube(
            [
                [-0.042, 0, thick, thick, thick],
                [0.042, 0, thick, thick, thick],
            ],
            6,
            paintPlain(one),
            { start: 0.006, end: 0.006 },
        )
            .rotateX(Math.PI / 2)
            .rotateY(turn)
            .translate(x, y, z);
    const spots = [0.27, 0.35, 0.43].flatMap((y): [number, number, number, number][] => [
        [0.15, y, 0.085, 0.35],
        [0.15, y, -0.085, -0.35],
        [-0.15, y, 0.08, -0.3],
        [-0.15, y, -0.08, 0.3],
    ]);
    const glow = color(0xffe27a);
    return {
        slot: 'torso',
        cover: { chest: coverChest(main) },
        add: {
            chest: [
                createPadding(main),
                ...spots.map((spot) => coil(...spot, COPPER)),
                createBlock([0.165, 0.35, 0], [0.012, 0.2, 0.012], trim),
            ],
        },
        shine: {
            chest: spots
                .filter((_, index) => index % 3 === 0)
                .map(([x, y, z, turn]) => coil(x * 1.02, y, z, turn, glow, 0.014)),
        },
    };
}

/** The arms under sleeves, whose shoulders and elbows show where the sleeves end. */
export const coverArms = (main: THREE.Color) => ({
    upperArm: paintPlain(main),
    lowerArm: (...[corner, normal, middle]: Parameters<Cover>) =>
        middle.y < 0.08 ? paintPlain(main)(corner, normal, middle) : undefined,
});

/** Long and straight, with a band around the cuff. */
export const createSleeves = (main: THREE.Color, band: THREE.Color) => ({
    upperArm: [
        createTube(
            [
                [-0.17, 0, 0.066, 0.066, 0.064],
                [-0.05, 0, 0.066, 0.064, 0.064],
                [0.15, 0, 0.056, 0.056, 0.056],
            ],
            7,
            paintPlain(main),
            { start: 0.03, end: 0.03 },
        ),
    ],
    lowerArm: [
        createTube(
            [
                [-0.15, 0, 0.056, 0.056, 0.056],
                [0.02, 0, 0.056, 0.056, 0.055],
                [0.115, 0, 0.056, 0.056, 0.054],
            ],
            7,
            paintPlain(main),
            { start: 0.03, end: -0.01 },
        ),
        createBand(0.075, 0.03, [0.06, 0.06, 0.058], band, 7),
    ],
});

/** Heavy and straight, down to the knees, with bright tape around the hem, chest and cuffs. */
export function createLongCoat({ main, trim }: Dyes): Garment {
    const [dark, lining] = [darken(main, 0.6), mute(0x8a6a44, 0.7, 0.8)];
    const cloth = paintPlain(main);
    const length = 0.62;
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
                        [0.13, 0, 0.132, 0.128, 0.16],
                        [0.27, 0, 0.142, 0.132, 0.168],
                        [0.38, 0.005, 0.162, 0.14, 0.195],
                        [0.47, 0, 0.145, 0.138, 0.215],
                        [0.52, 0, 0.115, 0.115, 0.185],
                        [0.56, 0, 0.08, 0.085, 0.11],
                    ],
                    10,
                    cloth,
                ),
                createBand(0.36, 0.036, [0.168, 0.146, 0.197], trim),
                // Clasps down the front, and a pocket with a flap.
                ...[0.2, 0.29, 0.42].map((y) =>
                    createBlock(
                        [0.158 - Math.abs(y - 0.38) * 0.1, y, 0],
                        [0.02, 0.022, 0.06],
                        IRON,
                    ),
                ),
                createBlock([0.158, 0.425, 0.085], [0.016, 0.06, 0.075], dark, [0, -0.35, 0]),
            ],
            ...createSleeves(main, trim),
        },
        cape: { add: createCollar(0.11, main, dark) },
        cloth: [
            {
                ...{ from: 0.16, to: Math.PI * 2 - 0.16, columns: 15 },
                rows: createSkirtRows(length, 0.075, 0.022),
                stiffness: 1.7,
                legRoom: 0.125,
                paint(_column, row, isInside) {
                    if (isInside) return paint.copy(lining).multiplyScalar(0.6);
                    if (row === 3) return trim;
                    return paint.copy(row > 4 ? dark : main).multiplyScalar(row === 0 ? 0.85 : 1);
                },
            },
        ],
    };
}

/** A shirt with rolled sleeves under an apron, for whoever works at a counter or a bench. */
export function createApron({ main, trim }: Dyes): Garment {
    const rolled = createBand(-0.045, 0.045, [0.053, 0.053, 0.052], darken(trim, 0.85), 7);
    return {
        slot: 'torso',
        cover: {
            chest(_corner, normal, middle) {
                if (middle.y > 0.57) return undefined;
                const isBib = normal.x > 0.35 && middle.y < 0.46;
                return paint.copy(isBib ? main : trim);
            },
            hips: () => paint.copy(trim),
            upperArm: () => paint.copy(trim),
            lowerArm: (_corner, _normal, middle) =>
                middle.y < -0.05 ? paint.copy(trim) : undefined,
        },
        add: {
            chest: [
                createBlock([0.125, 0.5, 0.075], [0.03, 0.12, 0.026], main, [0, 0, 0.6]),
                createBlock([0.125, 0.5, -0.075], [0.03, 0.12, 0.026], main, [0, 0, 0.6]),
                placeShape(
                    createBlock([0, 0, 0], [0.012, 0.07, 0.12], darken(main, 0.8)),
                    [0.152, 0.33, 0],
                ),
            ],
            hips: [createBand(0.15, 0.028, [0.124, 0.118, 0.15], BRASS)],
            lowerArm: [rolled],
        },
        cloth: [
            {
                ...{ from: -1.25, to: 1.25, columns: 7 },
                rows: createSkirtRows(0.52, 0.03, 0.012),
                stiffness: 1.3,
                paint: (_column, row, isInside) =>
                    paint.copy(main).multiplyScalar((isInside ? 0.55 : 1) * (row > 4 ? 0.75 : 1)),
            },
        ],
    };
}

/** Fitted, over a shirt that shows at the neck, with buttons and a watch chain. */
export function createWaistcoat({ main, trim }: Dyes): Garment {
    const shirt = color(0xbfb6a6);
    return {
        slot: 'torso',
        cover: {
            // Where the shoulders come through the waistcoat, they are part of it, or else its edge
            // would be ragged.
            chest: (_corner, _normal, middle) =>
                middle.y < 0.57 ? paint.copy(middle.y < 0.495 ? main : shirt) : undefined,
            upperArm: () => paint.copy(shirt),
        },
        add: {
            chest: [
                createTube(
                    [
                        [0.11, 0, 0.128, 0.122, 0.152],
                        [0.27, 0, 0.126, 0.115, 0.151],
                        [0.36, 0.01, 0.15, 0.125, 0.176],
                        [0.43, 0.005, 0.146, 0.13, 0.19],
                        [0.5, 0, 0.114, 0.12, 0.17],
                    ],
                    10,
                    paintPlain(main),
                ),
                // The shirt where it is open, down to a point. A piece of its own, because faces that
                // are painted one by one leave a jagged edge.
                paintShape(
                    createLoft(
                        [
                            { at: [0.15, 0.37, 0], size: [0.03, 0.004] },
                            { at: [0.152, 0.43, 0], size: [0.03, 0.04] },
                            { at: [0.112, 0.505, 0], size: [0.03, 0.075] },
                        ],
                        { up: [1, 0.2, 0], angles: FLAT, start: 0, end: 0 },
                    ),
                    paintPlain(shirt),
                ),
                ...[0.2, 0.27, 0.34].map((y) =>
                    createBlock([y > 0.3 ? 0.155 : 0.13, y, 0], [0.014, 0.02, 0.02], trim),
                ),
                createBlock([0.128, 0.235, 0.05], [0.012, 0.01, 0.085], trim, [0.35, -0.3, 0]),
            ],
        },
    };
}

/** Zipped, down to the hips, with a bright strip across the chest and around the cuffs. */
export const createJacket = ({ main, trim }: Dyes): Garment => ({
    slot: 'torso',
    cover: { ...coverArms(main), chest: coverChest(main) },
    add: {
        hips: [
            createTube(
                [
                    [0.03, 0, 0.148, 0.15, 0.188],
                    [0.07, 0, 0.15, 0.15, 0.19],
                    [0.17, 0, 0.133, 0.13, 0.162],
                ],
                10,
                (corner, normal) =>
                    paintPlain(corner.y < 0.06 ? darken(main, 0.6) : main)(corner, normal, corner),
            ),
        ],
        chest: [
            createTube(
                [
                    [0.15, 0, 0.133, 0.13, 0.162],
                    [0.27, 0, 0.15, 0.142, 0.178],
                    [0.38, 0.005, 0.165, 0.146, 0.2],
                    [0.47, 0, 0.146, 0.14, 0.215],
                    [0.52, 0, 0.115, 0.115, 0.185],
                    [0.56, 0, 0.08, 0.085, 0.11],
                ],
                10,
                paintPlain(main),
            ),
            createBand(0.36, 0.034, [0.17, 0.152, 0.2], trim),
            createBlock([0.158, 0.32, 0], [0.03, 0.3, 0.014], IRON, [0, 0, -0.06]),
        ],
        ...createSleeves(main, trim),
    },
    cape: { add: createCollar(0.09, main, darken(main, 0.6)) },
});

/** Loose and pulled over the head, down over the hips, with pockets. */
export const createSmock = ({ main, trim }: Dyes): Garment => ({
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
                    [0.13, 0, 0.132, 0.128, 0.16],
                    [0.25, 0, 0.158, 0.15, 0.185],
                    [0.38, 0.005, 0.168, 0.15, 0.202],
                    [0.47, 0, 0.146, 0.14, 0.215],
                    [0.52, 0, 0.115, 0.115, 0.185],
                    [0.56, 0, 0.08, 0.085, 0.11],
                ],
                10,
                paintPlain(main),
            ),
            createBlock([0.163, 0.4, 0.08], [0.018, 0.075, 0.08], trim, [0, -0.35, 0]),
            createBlock([0.163, 0.4, -0.08], [0.018, 0.075, 0.08], trim, [0, 0.35, 0]),
        ],
        ...createSleeves(main, trim),
    },
    cape: {
        add: [
            // A hood that is down.
            createTube(
                [
                    [0.5, -0.06, 0.05, 0.13, 0.15],
                    [0.56, -0.05, 0.05, 0.13, 0.15],
                    [0.6, -0.03, 0.06, 0.1, 0.12],
                ],
                9,
                paintPlain(darken(main, 0.8)),
                { start: 0.02, end: -0.04 },
            ),
        ],
    },
    cloth: [
        {
            ...{ from: 0, to: Math.PI * 2, columns: 14 },
            rows: createSkirtRows(0.36, 0.07, 0.022),
            stiffness: 1.5,
            legRoom: 0.125,
            paint: (_column, row, isInside) =>
                paint.copy(row === 5 ? trim : main).multiplyScalar(isInside ? 0.5 : 1 - 0.04 * row),
        },
    ],
});

/** A velvet bodice that leaves the shoulders bare, with a neckline of thread that still lights. */
export function createGown({ main, trim }: Dyes): Garment {
    const [neckline, hem] = [
        [0.142, 0.126, 0.187],
        [0.133, 0.128, 0.156],
    ] as const;
    return {
        slot: 'torso',
        bares: ['chest', 'upperArm', 'lowerArm'],
        cover: {
            chest: (_corner, _normal, middle) => (middle.y < 0.44 ? paint.copy(main) : undefined),
        },
        add: {
            chest: [
                createTube(
                    [
                        [0.12, 0, ...hem],
                        [0.26, 0, 0.115, 0.108, 0.14],
                        [0.36, 0.01, 0.15, 0.123, 0.174],
                        [0.44, 0.005, ...neckline],
                    ],
                    10,
                    (corner, normal, middle) => {
                        const isSilk = Math.abs(middle.z) < 0.06 && normal.x > 0.4;
                        return paintPlain(isSilk ? trim : main)(corner, normal, middle);
                    },
                ),
            ],
        },
        shine: {
            chest: [
                createBand(0.442, 0.009, [0.147, 0.124, 0.19], color(0xc79aff)),
                createBlock([0.158, 0.36, 0], [0.008, 0.15, 0.006], color(0xc79aff), [0, 0, 0.06]),
            ],
        },
    };
}
