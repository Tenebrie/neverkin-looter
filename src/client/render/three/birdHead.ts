import * as THREE from 'three/webgpu';
import type { Plumage, Three } from './birdPlumage.ts';
import { CLAW, color, paintIn } from './birdPlumage.ts';
import type { SkinRing, Spot } from './facetedSkin.ts';
import { createSkin, growFeather, layOnSkin } from './facetedSkin.ts';
import type { Paint } from './loftShapes.ts';
import type { HatSeat } from './personShapes.ts';
import {
    createBlade,
    createLoft,
    mergeShapes,
    mirrorShape,
    paintShape,
    ramp,
} from './loftShapes.ts';

// The head and the neck of a bird person: flat on top, widest at the eyes, and running into a neck nearly as wide.

/** Where the head is, from the hips up on a chest that leans, and how low on it hats sit. */
export const HEAD_AT = { ahead: -0.023, up: 0.883 };
export const HAT_SEAT: HatSeat = { at: [-0.012, 0.06, 0], turn: 0.14, size: 0.46, isDeep: true };

const EYE_WHITE = color(0xcfc6c0);
const PUPIL = color(0x0d090d);
const GLINT = color(0xf8f5ff);
const SIDES = [-1, 1] as const;
const paint = new THREE.Color();

/** The part of a head that is wider than the neck, measured from its middle. */
const SKULL: readonly SkinRing[] = [
    [-0.045, -0.002, 0.095, 0.111, 0.106],
    [0.01, 0, 0.111, 0.121, 0.13],
    [0.045, -0.002, 0.109, 0.122, 0.127],
    [0.074, -0.009, 0.095, 0.108, 0.109],
    [0.099, -0.02, 0.06, 0.074, 0.068],
];
/** Below, it closes inside of the neck, so that it can turn on it without a seam. */
const HEAD = createSkin(
    [[-0.14, -0.05, 0.034, 0.042, 0.036], [-0.088, -0.018, 0.068, 0.09, 0.074], ...SKULL],
    14,
);
/** What feathers of the head lie on: the head, and the neck as it goes on below. */
const MANE = createSkin(
    [[-0.2, -0.075, 0.055, 0.072, 0.066], [-0.1, -0.028, 0.068, 0.088, 0.073], ...SKULL],
    14,
);
/** Measured from the hips, on a chest that leans: up and back, and then ahead again into the head. */
const THROAT = createSkin(
    [
        [0.4, 0, 0.1, 0.082, 0.122],
        [0.47, 0, 0.098, 0.084, 0.134],
        [0.53, -0.002, 0.088, 0.074, 0.116],
        [0.585, -0.018, 0.074, 0.066, 0.088],
        [0.631, -0.034, 0.063, 0.063, 0.071],
        [0.69, -0.046, 0.055, 0.061, 0.061],
        [0.764, -0.043, 0.051, 0.06, 0.057],
        [0.84, -0.033, 0.046, 0.055, 0.052],
    ],
    12,
);

const mirror = ([around, y]: Spot, side: number): Spot => [around * side, y];

/** From the beak to the outer corner, over the middle of the eye, in metres. */
const EYE = { around: 0.74, y: 0.012, half: 0.036, top: 0.0215, bottom: 0.018, tilt: 0.2 };
const RADIAN = 0.112;

/** A spot around an eye: `along` it away from the beak and `up`, in metres, on the slant that it has. */
function atEye(along: number, up: number, side: number): Spot {
    const [cos, sin] = [Math.cos(EYE.tilt), Math.sin(EYE.tilt)];
    return [
        (EYE.around + (along * cos - up * sin) / RADIAN) * side,
        EYE.y + along * sin + up * cos,
    ];
}
/** How high the upper lid is over the slant, and how low the lower one. Their corners are pointed. */
const getLid = (along: number) => EYE.top * (1 - Math.abs(along / EYE.half) ** 2.3);
const getLower = (along: number) => -EYE.bottom * (1 - Math.abs(along / EYE.half) ** 2);
const between = (from: number, to: number, count: number) =>
    Array.from({ length: count }, (_, index) => from + ((to - from) * index) / (count - 1));

/** An almond under a dark lid, with an iris that both lids cut, and a glint. */
function createEye({ lids, iris, face }: Plumage, side: number): THREE.BufferGeometry[] {
    const spots = (points: readonly (readonly [number, number])[]) =>
        points.map(([along, up]) => atEye(along, up, side));
    const across = between(-EYE.half, EYE.half, 11);
    const almond = (more: number) =>
        spots([
            ...across.map(
                (along) => [along * (1 + more / EYE.half), getLid(along) + more] as const,
            ),
            ...across
                .toReversed()
                .slice(1, -1)
                .map(
                    (along) =>
                        [along * (1 + more / EYE.half), getLower(along) - more * 0.8] as const,
                ),
        ]);
    /** A circle, as far as the lids are open. */
    const disc = (radius: number, x: number, y: number) =>
        spots(
            between(0, Math.PI * 2, 19)
                .slice(1)
                .map((angle) => {
                    const along = x + Math.cos(angle) * radius;
                    const up = y + Math.sin(angle) * radius;
                    return [along, Math.min(getLid(along), Math.max(getLower(along), up))] as const;
                }),
        );
    const lay = (outline: readonly Spot[], above: number, one: THREE.Color) =>
        layOnSkin(HEAD, outline, above, one);
    // The upper lid is a line that swells, and runs out into a wing.
    const upper = between(-EYE.half * 1.08, EYE.half * 1.05, 11);
    const swell = (at: number) => 0.0035 + 0.006 * ramp(at, -EYE.half, EYE.half * 0.6);
    const lid = (at: number) => Math.max(-0.002, getLid(at));
    const line = spots([
        ...upper.map((along) => [along, lid(along) - 0.0015] as const),
        ...upper.toReversed().map((along) => [along, lid(along) + swell(along)] as const),
    ]);
    const lashes = [0, 1, 2].map((index) => {
        const from = EYE.half * (0.95 - index * 0.24);
        const [root, tip] = [
            atEye(from, getLid(from) + 0.002, side),
            atEye(EYE.half * (1.72 - index * 0.3), 0.007 + index * 0.0095, side),
        ];
        return growFeather(HEAD, root, tip, {
            ...{ width: 0.0045, off: 0.017 },
            paint: () => paint.copy(CLAW),
        });
    });
    const under = across.slice(3).map((along) => [along, getLower(along)] as const);
    const lower = spots([
        ...under,
        ...under.toReversed().map(([along, up]) => [along * 1.02, up - 0.003] as const),
    ]);
    const wide = face.kind === 'shadowed' ? 0.013 : 0.007;
    return [
        lay(almond(wide), 0.004, lids),
        lay(almond(0), 0.006, EYE_WHITE),
        lay(disc(0.023, -0.002, 0.005), 0.0075, iris),
        lay(disc(0.0135, -0.002, 0.005), 0.009, PUPIL),
        lay(disc(0.0052, -0.0095, 0.0125), 0.0112, GLINT),
        lay(line, 0.0105, CLAW),
        lay(lower, 0.0095, CLAW),
        ...lashes,
    ];
}

/**
 * Half of a shell, and its mirror image: `rows` of points from the middle outwards, each joined with the next. Every row
 * has as many.
 */
function createShell(rows: readonly (readonly Three[])[], inside: Three): THREE.BufferGeometry {
    const middle = new THREE.Vector3(...inside);
    const points = rows.slice(1).flatMap((next, index) =>
        next.slice(1).flatMap((end, at) => {
            const row = rows[index] ?? next;
            const [a, b, c] = [row[at] ?? end, row[at + 1] ?? end, next[at] ?? end];
            return [
                [a, b, end],
                [a, end, c],
            ].flatMap((face) => {
                const [one, two, three] = face.map((point) => new THREE.Vector3(...point)) as [
                    THREE.Vector3,
                    THREE.Vector3,
                    THREE.Vector3,
                ];
                const out = two.clone().sub(one).cross(three.clone().sub(one));
                const isOut = out.dot(one.clone().sub(middle)) > 0;
                return (isOut ? [one, two, three] : [one, three, two]).flatMap((corner) =>
                    corner.toArray(),
                );
            });
        }),
    );
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    shape.computeVertexNormals();
    return mergeShapes([shape, mirrorShape(shape.clone())]);
}

/** The cutting edge of the upper half of a beak, on the right, from inside of the face to the hook. */
const BEAK_EDGE: readonly Three[] = [
    [0.074, -0.018, 0.044],
    [0.104, -0.022, 0.037],
    [0.128, -0.027, 0.025],
    [0.145, -0.035, 0.013],
];
const HOOK: Three = [0.157, -0.064, 0];

/** Broad where it grows out of the brow, and hooked. Its lower half is tucked under the hook, and the mouth is between. */
function createBeak({ beak }: Plumage): THREE.BufferGeometry[] {
    const ridge: readonly Three[] = [
        [0.082, 0.036, 0],
        [0.118, 0.022, 0],
        [0.143, 0.003, 0],
        [0.159, -0.021, 0],
    ];
    const shoulders: readonly Three[] = [
        [0.082, 0.018, 0.031],
        [0.112, 0.006, 0.0305],
        [0.137, -0.008, 0.0215],
        [0.154, -0.027, 0.012],
    ];
    const upper = createShell(
        [
            ...ridge.map((top, index) => {
                const edge = BEAK_EDGE[index] ?? HOOK;
                return [top, shoulders[index] ?? top, edge, [edge[0], edge[1], 0] as const];
            }),
            [HOOK, HOOK, HOOK, HOOK],
        ],
        [0.11, -0.012, 0],
    );
    // Just inside of the edge above it, as far as the line of the mouth between them.
    const rim = BEAK_EDGE.map(([x, y, z], index): Three => [
        x - 0.002,
        y - 0.0035,
        z - 0.003 - index * 0.0005,
    ]);
    const chin = [-0.047, -0.048, -0.046, -0.043];
    const lower = createShell(
        rim.map(([x, y, z], index) => {
            const low = chin[index] ?? y;
            return [
                [x, y, 0],
                [x, y, z],
                [x - 0.004, low + 0.004, z * 0.55],
                [x - 0.004, low, 0],
            ] as const;
        }),
        [0.1, -0.034, 0],
    );
    const mouth = createShell(
        BEAK_EDGE.map(([x, y, z], index) => {
            const [rimX, rimY, rimZ] = rim[index] ?? [x, y, z];
            return [
                [x, y, z - 0.0005],
                [rimX, rimY - 0.0005, rimZ + 0.0005],
            ] as const;
        }),
        [0.1, -0.02, 0],
    );
    const nostrils = SIDES.map((side) =>
        createBlade([0.116, 0.003, side * 0.0305], [0.103, 0.005, side * 0.0345], 0.0042, [
            0.4,
            0.5,
            side,
        ]),
    );
    const inMouth = beak.root.clone().lerp(CLAW, 0.8);
    return [
        paintShape(upper, (corner, normal) =>
            paint
                .copy(beak.root)
                .lerp(beak.tip, ramp(corner.x - corner.y * 0.5, 0.135, 0.165))
                .multiplyScalar(1 - 0.35 * ramp(normal.y, 0, -0.9)),
        ),
        paintShape(lower, paintIn(beak.root.clone().lerp(beak.tip, 0.2), 0.2)),
        paintShape(mouth, () => inMouth, 0),
        ...nostrils.map((one) => paintShape(one, () => paint.copy(CLAW), 0)),
    ];
}

/** Specks on the crown, each a small pointed sliver. */
const createSpecks = (
    spots: readonly (readonly [around: number, y: number, size: number])[],
    one: THREE.Color,
) =>
    spots.flatMap(([around, y, size]) =>
        SIDES.map((side) =>
            layOnSkin(
                HEAD,
                (
                    [
                        [around - size * 3.5, y + size * 0.5],
                        [around + size * 2, y + size * 0.35],
                        [around + size * 5, y - size * 0.9],
                        [around - size, y - size * 0.35],
                    ] as const
                ).map((spot) => mirror(spot, side)),
                0.004,
                one,
            ),
        ),
    );

/** The pale face of a capped head, from the middle to the right, and how far beyond it its edge is. */
const PALE_FACE: readonly Spot[] = [
    [0, -0.174],
    [0, -0.02],
    [0.3, -0.004],
    [0.42, 0.028],
    [0.68, 0.049],
    [0.95, 0.05],
    [1.16, 0.034],
    [1.24, 0.008],
    [1.14, -0.022],
    [1.3, -0.052],
    [1.02, -0.09],
    [0.95, -0.174],
];

function createMarkings({ pale, face, main }: Plumage): THREE.BufferGeometry[] {
    const lay = (outline: readonly Spot[], above: number, one: THREE.Color) =>
        SIDES.map((side) =>
            layOnSkin(
                HEAD,
                outline.map((spot) => mirror(spot, side)),
                above,
                one,
            ),
        );
    if (face.kind === 'capped') {
        const edge = PALE_FACE.map(([around, y]): Spot => {
            // Its lower end is where the neck goes on.
            if (around === 0 || y < -0.17) return [around, y];
            return [around + (around > 0.6 ? 0.09 : -0.05), y + (y > -0.02 ? 0.006 : -0.006)];
        });
        return [...lay(edge, 0.0015, face.edge), ...lay(PALE_FACE, 0.003, pale)];
    }
    if (face.kind === 'shadowed') {
        const arch = between(-0.75, 1, 8).map(
            (part) => [0.76 + part * 0.42, 0.048 + 0.012 * (1 - (part - 0.2) ** 2)] as const,
        );
        const thick = (index: number) => 0.0033 * Math.sin(((index + 0.6) / 8.2) * Math.PI);
        const upper = arch.map(([around, y], index): Spot => [around, y + thick(index)]);
        const lower = arch.map(([around, y], index): Spot => [around, y - thick(index)]);
        return lay([...upper, ...lower.toReversed()], 0.0065, face.brow);
    }
    return [
        // A shade that lies over the eyes, and a streak that runs down from them.
        ...lay(
            [
                [0.22, 0.03],
                [0.5, 0.062],
                [0.95, 0.064],
                [1.25, 0.04],
                [0.95, 0.034],
                [0.6, 0.032],
            ],
            0.0025,
            main,
        ),
        ...lay(
            [
                [0.36, -0.008],
                [0.58, -0.014],
                [0.62, -0.05],
                [0.5, -0.06],
            ],
            0.003,
            face.streaks,
        ),
        ...[0, 1, 2, 3].flatMap((index) =>
            lay(
                [
                    [1.18 - index * 0.02, 0.012 - index * 0.017],
                    [1.32, 0.017 - index * 0.018],
                    [1.55, 0.006 - index * 0.021],
                    [1.32, 0.009 - index * 0.018],
                ],
                0.003,
                face.streaks,
            ),
        ),
        ...createSpecks(
            [
                [0.35, 0.085, 0.015],
                [0.95, 0.09, 0.017],
                [1.35, 0.08, 0.017],
                [1.6, 0.06, 0.015],
                [2.0, 0.091, 0.017],
            ],
            face.streaks,
        ),
    ];
}

/** Where feathers of the head begin and where they point, on the right: few and large, back and down. */
const CHEEKS: readonly (readonly [from: Spot, to: Spot, width: number, off: number])[] = [
    [[1.4, 0.02], [2.02, -0.09], 0.036, 0.03],
    [[1.28, -0.03], [1.72, -0.155], 0.038, 0.026],
    [[0.95, -0.055], [1.12, -0.14], 0.036, 0.008],
];
const BACK: readonly (readonly [from: Spot, to: Spot, width: number, off: number])[] = [
    [[1.7, 0.066], [2.35, 0.0], 0.044, 0.044],
    [[2.55, 0.074], [2.86, 0.012], 0.046, 0.062],
    [[1.9, 0.02], [2.4, -0.09], 0.046, 0.044],
    [[2.55, 0.02], [2.85, -0.085], 0.048, 0.062],
    [[1.95, -0.05], [2.2, -0.18], 0.044, 0.024],
    [[2.65, -0.045], [2.85, -0.185], 0.048, 0.034],
];

/** Flat on top, with eyes that look ahead as well as aside, over a neck of long feathers. */
export function createHead(plumage: Plumage): THREE.BufferGeometry {
    const { pale, crown, nape, face } = plumage;
    const isCapped = face.kind === 'capped';
    const mark = face.kind === 'streaked' ? face.streaks : undefined;
    const paintSkull: Paint = (_corner, normal, middle) => {
        const around = Math.abs(Math.atan2(middle.z, middle.x));
        const isBack = around > 1.75 || middle.y > 0.058;
        const own = isBack ? (middle.y > 0.05 ? crown : nape) : isCapped ? crown : pale;
        return paint.copy(own).multiplyScalar(1 - 0.15 * ramp(normal.y, -0.1, -0.9));
    };
    const feathers = SIDES.flatMap((side) => [
        ...CHEEKS.map(([from, to, width, off], index) =>
            growFeather(MANE, mirror(from, side), mirror(to, side), {
                ...{ width, off },
                paint: paintIn(isCapped && index < 1 ? nape : pale, 0.25),
                mark,
            }),
        ),
        ...BACK.map(([from, to, width, off], index) =>
            growFeather(MANE, mirror(from, side), mirror(to, side), {
                ...{ width, off },
                paint: paintIn(index < 2 ? crown : nape, 0.25),
                mark,
            }),
        ),
    ]);
    const spine = [0.076, 0.02, -0.05].map((y, index) =>
        growFeather(MANE, [Math.PI, y], [Math.PI, y - 0.11 - index * 0.01], {
            ...{ width: 0.048, off: 0.06 - index * 0.012 },
            paint: paintIn(index < 1 ? crown : nape, 0.25),
            mark,
        }),
    );
    return mergeShapes([
        paintShape(HEAD.createShape(0.011), paintSkull),
        ...createMarkings(plumage),
        ...SIDES.flatMap((side) => createEye(plumage, side)),
        ...createBeak(plumage),
        ...feathers,
        ...spine,
    ]);
}

/** Widens into the chest, with rows of feathers that lie over whatever is worn below them. */
export function createNeck({ pale, nape, face }: Plumage): {
    skin: THREE.BufferGeometry;
    feathers: readonly THREE.BufferGeometry[];
} {
    const paintNeck: Paint = (_corner, normal, middle) =>
        paint
            .copy(Math.abs(Math.atan2(middle.z, middle.x)) > 1.75 ? nape : pale)
            .multiplyScalar(1 - 0.3 * ramp(normal.y, 0, -0.9));
    /** Around from the front, where it begins, where it ends, how wide it is and how far its tip stands off. */
    const places: readonly (readonly [number, number, number, number, number])[] = [
        [0, 0.585, 0.425, 0.05, 0.03],
        [0.48, 0.6, 0.45, 0.052, 0.028],
        [0.95, 0.6, 0.475, 0.054, 0.022],
        [1.5, 0.61, 0.5, 0.056, 0.022],
        [2.1, 0.63, 0.5, 0.056, 0.026],
        [2.75, 0.64, 0.5, 0.056, 0.028],
        [0, 0.765, 0.6, 0.03, 0.007],
        [0.55, 0.755, 0.62, 0.032, 0.007],
        [1.1, 0.76, 0.6, 0.034, 0.009],
        [1.75, 0.7, 0.575, 0.042, 0.02],
        [2.45, 0.7, 0.565, 0.044, 0.024],
    ];
    const plumes = places.flatMap(([around, from, to, width, off]) =>
        (around === 0 ? [1] : SIDES).map((side) =>
            growFeather(THROAT, mirror([around, from], side), mirror([around, to], side), {
                ...{ width, off },
                paint: paintIn(around > 1.7 ? nape : pale, 0.3),
                mark: face.kind === 'streaked' && around > 0.4 ? face.streaks : undefined,
            }),
        ),
    );
    return { skin: paintShape(THROAT.createShape(), paintNeck), feathers: plumes };
}

/** Long black quills with a broad end, loose, as if she had put them behind her ear. */
export const createQuills = (dark: THREE.Color) => (): THREE.BufferGeometry[] =>
    (
        [
            [1.32, 0.2, 0.3],
            [1.02, 0.29, -0.35],
            [0.74, 0.27, 0.5],
            [0.46, 0.34, -0.2],
            [0.2, 0.3, 0.45],
            [-0.06, 0.33, -0.5],
            [-0.36, 0.25, 0.15],
        ] as const
    ).map(([up, long, aside], index) => {
        const from: Three = [-0.075 - index * 0.005, 0.085 - index * 0.016, aside * 0.06];
        const at = (part: number): Three => [
            from[0] - Math.cos(up) * long * part,
            // They hang a little under their own weight.
            from[1] + Math.sin(up) * long * part - 0.035 * part * part,
            from[2] + aside * 0.22 * part,
        ];
        return paintShape(
            mergeShapes([
                createLoft(
                    [
                        { at: from, size: [0.005, 0.005] },
                        { at: at(0.55), size: [0.004, 0.004] },
                    ],
                    { up: [0, 1, 0], sides: 4, start: 0, end: 0 },
                ),
                createBlade(at(0.34), at(1), 0.029, [0.25, 0.5, aside < 0 ? -1 : 1]),
            ]),
            paintIn(dark, 0.1),
        );
    });

/** A thin band around the head that dips to a point on the brow, with a crescent in it. */
export function createCirclet(one: THREE.Color): THREE.BufferGeometry[] {
    const band = between(-2.5, 2.5, 29).map((around) => {
        const dip = 0.03 * Math.max(0, 1 - Math.abs(around) / 0.5);
        const { at } = HEAD.find([around, 0.064 - dip], 0.006);
        return { at: at.toArray(), size: [0.0055, 0.004] as const };
    });
    const { at: brow, out } = HEAD.find([0, 0.058], 0.014);
    const moon = between(0, 1, 9).map((part) => {
        const angle = Math.PI * (0.8 + part * 1.4);
        const [y, z] = [Math.sin(angle) * 0.017, Math.cos(angle) * 0.017];
        return {
            at: [brow.x - (y * out.y) / out.x, brow.y + y, z] as const,
            size: [0.004, 0.001 + 0.006 * Math.sin(part * Math.PI)] as const,
        };
    });
    return [
        createLoft(band, { up: [0, 1, 0], sides: 4, start: 0, end: 0 }),
        createLoft(moon, { up: [1, 0, 0], sides: 4, start: 0.003, end: 0.003 }),
    ].map((shape) => paintShape(shape, () => paint.copy(one), 0.03));
}
