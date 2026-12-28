import * as THREE from 'three/webgpu';
import type { Plumage, Three } from './birdPlumage.ts';
import { CLAW, color, paintIn } from './birdPlumage.ts';
import type { SkinRing, Spot } from './facetedSkin.ts';
import { createSkin, growFeather, layOnSkin } from './facetedSkin.ts';
import { createFeather, createSurface, lookLike, scatter } from './birdFeathers.ts';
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

// The head of a bird person: domed, widest at the eyes, with rows of feathers that run back from the beak, and where her neck
// comes out of her chest.

/** Where the head is, from the hips up on a chest that leans, and how low on it hats sit. */
export const HEAD_AT = { ahead: -0.023, up: 0.925 };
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
    [0.076, -0.008, 0.096, 0.112, 0.111],
    [0.102, -0.018, 0.074, 0.09, 0.083],
    [0.119, -0.028, 0.042, 0.053, 0.045],
];
/** How much higher its middle is than its last ring. */
const TOP = 0.006;
/** Below, it closes inside of the neck, so that it can turn on it without a seam. */
const HEAD = createSkin(
    [[-0.14, -0.05, 0.034, 0.042, 0.036], [-0.088, -0.018, 0.068, 0.09, 0.074], ...SKULL],
    14,
);
/** Where the chest runs into the neck, measured from the hips. The rest of that is in `birdNeck.ts`. */
const THROAT = createSkin(
    [
        [0.4, 0, 0.1, 0.082, 0.122],
        [0.47, 0, 0.098, 0.084, 0.134],
        [0.53, -0.002, 0.088, 0.074, 0.116],
        [0.58, -0.014, 0.068, 0.058, 0.086],
        [0.61, -0.024, 0.046, 0.042, 0.05],
    ],
    12,
);

/** What of that comes out of whatever she wears. */
const COLLAR = createSkin(
    [
        [0.5, 0, 0.07, 0.06, 0.09],
        [0.545, -0.004, 0.072, 0.062, 0.09],
        [0.58, -0.012, 0.064, 0.056, 0.076],
        [0.61, -0.022, 0.046, 0.042, 0.05],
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

/** Where the feathers of a head are measured from: how far around from the beak, over the crown or under the eyes. */
const MIDDLE = new THREE.Vector3(-0.008, 0.018, 0);
const SKULL_SHAPE = HEAD.createShape(TOP);
const findOnHead = createSurface(SKULL_SHAPE, MIDDLE);
/** `over` is how far back from the beak, and `aside` how far from the crown to the throat, in radians. */
const getWay = (over: number, aside: number, sinks = 0) =>
    new THREE.Vector3(
        Math.cos(over),
        Math.sin(over) * Math.cos(aside) - sinks,
        Math.sin(over) * Math.sin(aside),
    );
const toSpot = ({ x, y, z }: THREE.Vector3): Spot => [Math.atan2(z, x), y];
/** Whether a feather would lie over an eye or its lashes. */
function isOnEye(at: THREE.Vector3): boolean {
    const [around, y] = toSpot(at);
    const [cos, sin] = [Math.cos(EYE.tilt), Math.sin(EYE.tilt)];
    const [along, up] = [(Math.abs(around) - EYE.around) * RADIAN, y - EYE.y];
    const [x, height] = [along * cos + up * sin, up * cos - along * sin];
    return x > -0.05 && x < 0.066 && height > -0.031 && height < 0.034;
}
/** Whether a spot is in an outline, on either side. */
function isWithin([around, y]: Spot, outline: readonly Spot[]): boolean {
    const x = Math.abs(around);
    return outline.reduce((isIn, [toX, toY], index) => {
        const [fromX, fromY] = outline.at(index - 1) ?? [toX, toY];
        const isCrossed = fromY > y !== toY > y;
        return isCrossed && x < fromX + ((y - fromY) / (toY - fromY)) * (toX - fromX)
            ? !isIn
            : isIn;
    }, false);
}

/** Rows from the beak to the nape: how far back they begin, how long and wide their feathers are, and how far those stand off. */
const ROWS = [
    { over: 0.6, long: 0.6, wide: 0.0135, off: 0.004 },
    { over: 0.96, long: 0.66, wide: 0.0165, off: 0.007 },
    { over: 1.34, long: 0.72, wide: 0.019, off: 0.012 },
    { over: 1.74, long: 0.8, wide: 0.021, off: 0.02 },
    { over: 2.14, long: 0.86, wide: 0.022, off: 0.032 },
    { over: 2.54, long: 0.88, wide: 0.022, off: 0.04 },
] as const;
/** From the crown down to below the cheeks, where the neck begins. */
const LOWEST = 2.35;
/** How far apart two of a row are, as an angle at the widest of the head. */
const BESIDE = 0.27;

/** All over the head, each row over the next, except where the eyes and the beak are. */
function createCover({ pale, crown, nape, face }: Plumage): THREE.BufferGeometry[] {
    const isCapped = face.kind === 'capped';
    const isStreaked = face.kind === 'streaked';
    /** What colour the head has at a spot. */
    const getColor = (at: THREE.Vector3, over: number): THREE.Color => {
        if (isCapped) return isWithin(toSpot(at), PALE_FACE) ? pale : at.y > 0.03 ? crown : nape;
        if (at.y > 0.05 && over > 0.75) return crown;
        return over > 1.95 ? nape : pale;
    };
    return ROWS.flatMap(({ over, long, wide, off }, row) => {
        const apart = BESIDE / Math.sin(Math.min(2.2, over));
        const count = Math.floor(LOWEST / apart);
        const isOdd = row % 2 === 1;
        return Array.from({ length: count * 2 + 1 }, (_, index) => index - count).flatMap(
            (index) => {
                const aside = (index + (isOdd ? 0.5 : 0)) * apart;
                if (Math.abs(aside) > LOWEST) return [];
                const seed = row * 41 + index;
                // No two are as long, and those on the side of the head hang a little.
                const own = long * (0.8 + 0.4 * scatter(seed + 0.7));
                const side = Math.abs(Math.sin(aside));
                const hangs = side * 0.75 * own;
                const end = Math.min(over + own, Math.PI + 0.5 - side * 0.75);
                const from = findOnHead(getWay(over, aside), -0.002);
                const middle = findOnHead(
                    getWay(over + (end - over) * 0.45, aside, hangs * 0.35),
                    off * 0.5 + 0.004,
                );
                const tip = findOnHead(getWay(end, aside, hangs), off);
                if ([from.at, middle.at, tip.at].some(isOnEye)) return [];
                // Smooth below the eyes, as far as the cheeks.
                if (over < 1.3 && Math.abs(aside) > 1.25) return [];
                const isCheek = Math.abs(aside) > 1.2 && over < 1.9;
                const mark = isStreaked && !isCheek && over > 0.8 ? face.streaks : undefined;
                return [
                    createFeather({
                        spine: [from.at, middle.at, tip.at],
                        widths: [wide * 0.4, wide, 0],
                        out: from.out.add(tip.out).normalize(),
                        look: lookLike(getColor(from.at, over), seed, mark),
                        isFlat: off < 0.02,
                    }),
                ];
            },
        );
    });
}

/** Under the cover, from behind one cheek around to the other: long ones that hang over the neck, wherever it bends. */
function createMane({ pale, nape, face }: Plumage): THREE.BufferGeometry[] {
    const count = 15;
    return [0, 1].flatMap((row) =>
        Array.from({ length: count - row }, (_, index) => {
            const seed = 600 + row * 50 + index;
            const from = Math.PI + ((index - (count - row - 1) / 2) / count) * 3.9;
            const [ahead, aside] = [Math.cos(from), Math.sin(from)];
            const behind = ramp(-ahead, -0.3, 0.8);
            const root = findOnHead(new THREE.Vector3(ahead, -0.32 + row * 0.3, aside), -0.003);
            const out = new THREE.Vector3(ahead, 0.25, aside).normalize();
            const long = (0.095 + 0.055 * behind) * (0.75 + 0.5 * scatter(seed + 0.7));
            const at = (part: number, off: number) =>
                root.at
                    .clone()
                    .add(new THREE.Vector3(ahead * off, -long * part, aside * off * 0.8));
            return createFeather({
                spine: [root.at, at(0.4, 0.014 + row * 0.006), at(1, 0.006 + 0.022 * behind)],
                widths: [0.009, 0.02, 0],
                out,
                look: lookLike(
                    behind > 0.25 || face.kind === 'capped' ? nape : pale,
                    seed,
                    face.kind === 'streaked' && behind > 0.3 ? face.streaks : undefined,
                ),
            });
        }),
    );
}

/** Over each eye, from the beak back past its outer corner: layers that shade it, and make her look as proud as she is. */
const BROW: readonly (readonly [from: Spot, to: Spot, width: number, off: number])[] = [
    [[0.2, 0.036], [0.66, 0.056], 0.011, 0.012],
    [[0.36, 0.044], [0.94, 0.066], 0.0125, 0.015],
    [[0.62, 0.052], [1.24, 0.068], 0.013, 0.017],
    [[0.92, 0.056], [1.56, 0.062], 0.014, 0.022],
    [[1.2, 0.051], [1.86, 0.046], 0.015, 0.027],
];

function createBrow({ crown, face, main }: Plumage, side: number): THREE.BufferGeometry[] {
    const one = face.kind === 'shadowed' ? face.brow : face.kind === 'capped' ? crown : main;
    // A dark brow over a pale face is one line that swells, and others are only shade.
    const slim = face.kind === 'shadowed' ? 0.62 : 1;
    return BROW.map(([from, to, width, off], index) => {
        const [root, tip] = [
            HEAD.find(mirror(from, side), -0.001),
            HEAD.find(mirror(to, side), off),
        ];
        const middle = HEAD.find(
            mirror([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.003], side),
            off * 0.7 + 0.004,
        );
        return createFeather({
            spine: [root.at, middle.at, tip.at],
            widths: [width * 0.35 * slim, width * slim, 0],
            out: middle.out.add(new THREE.Vector3(0, 0.5, 0)).normalize(),
            look: lookLike(one, 400 + index),
        });
    });
}

/** Rows of feathers over a domed skull, with eyes that look ahead as well as aside. */
export function createHead(plumage: Plumage): THREE.BufferGeometry {
    const { pale, crown, nape, face } = plumage;
    const isCapped = face.kind === 'capped';
    const paintSkull: Paint = (_corner, normal, middle) => {
        const around = Math.abs(Math.atan2(middle.z, middle.x));
        const isBack = around > 1.75 || middle.y > 0.058;
        const own = isBack ? (middle.y > 0.05 ? crown : nape) : isCapped ? crown : pale;
        // Darker where feathers lie over it.
        return paint
            .copy(own)
            .multiplyScalar((isBack ? 0.7 : 1) - 0.15 * ramp(normal.y, -0.1, -0.9));
    };
    return mergeShapes([
        paintShape(SKULL_SHAPE.clone(), paintSkull),
        ...createMarkings(plumage),
        ...createCover(plumage),
        ...createMane(plumage),
        ...SIDES.flatMap((side) => [...createEye(plumage, side), ...createBrow(plumage, side)]),
        ...createBeak(plumage),
    ]);
}

/** Where it widens into the chest, with feathers that lie over whatever is worn below them. */
export function createBib({ pale, nape, face }: Plumage): {
    skin: THREE.BufferGeometry;
    feathers: readonly THREE.BufferGeometry[];
} {
    const paintNeck: Paint = (_corner, normal, middle) =>
        paint
            .copy(Math.abs(Math.atan2(middle.z, middle.x)) > 1.75 ? nape : pale)
            .multiplyScalar(1 - 0.3 * ramp(normal.y, 0, -0.9));
    /** Around from the front, where it begins, where it ends, how wide it is and how far its tip stands off. */
    const places: readonly (readonly [number, number, number, number, number])[] = [
        [0, 0.585, 0.425, 0.042, 0.03],
        [0.42, 0.6, 0.44, 0.044, 0.028],
        [0.85, 0.6, 0.462, 0.046, 0.024],
        [1.3, 0.6, 0.485, 0.046, 0.022],
        [1.8, 0.605, 0.5, 0.048, 0.024],
        [2.35, 0.605, 0.5, 0.048, 0.027],
        [2.9, 0.605, 0.49, 0.048, 0.028],
        [0.2, 0.605, 0.5, 0.034, 0.032],
        [0.65, 0.605, 0.515, 0.036, 0.03],
        [1.1, 0.605, 0.53, 0.036, 0.028],
    ];
    const plumes = places.flatMap(([around, from, to, width, off], index) =>
        (around === 0 ? [1] : SIDES).map((side) => {
            const root = THROAT.find(mirror([around, from], side), -0.005);
            const tip = THROAT.find(mirror([around, to], side), off);
            const out = root.out.clone().add(tip.out).normalize();
            const middle = root.at.clone().lerp(tip.at, 0.38).addScaledVector(out, 0.004);
            return createFeather({
                spine: [root.at, middle, tip.at],
                widths: [width * 0.4, width, 0],
                out,
                look: lookLike(
                    around > 1.7 ? nape : pale,
                    index * 2 + side,
                    face.kind === 'streaked' && around > 0.4 ? face.streaks : undefined,
                    0.86,
                ),
            });
        }),
    );
    return { skin: paintShape(COLLAR.createShape(), paintNeck), feathers: plumes };
}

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
