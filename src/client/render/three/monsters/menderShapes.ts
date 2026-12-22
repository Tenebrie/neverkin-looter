import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import {
    createBlade,
    createLoft,
    createUpright,
    mergeShapes,
    placeShape,
    ramp,
} from '../loftShapes.ts';
import type { Three } from './boneSkin.ts';
import { paintPart } from './boneSkin.ts';

// The Mender: a crab that moved into a bell buoy, facing +x on y = 0. Its colours are those of the
// buoys in `scripts/harbourProps.py`.

export const MENDER_FRAME = {
    /** Without the gull. */
    height: 2.1,
    /** What the bell and the gull sit on, in the space of the buoy. */
    pivot: [0, 1.98, 0] as Three,
    perch: [0, 2.2, 0] as Three,
    /** Where the rope is tied to the bell, from its pivot. */
    tie: [0, -0.62, 0.27] as Three,
    eye: [0.36, 0.7, 0.15] as Three,
    legs: [48, 92, 138].flatMap((degrees) => [degrees, -degrees]),
    /** How far from its middle its legs start, and where they stand. */
    hip: { out: 0.3, y: 0.62 },
    foot: 0.62,
    thigh: 0.42,
    shin: 0.84,
    claw: { shoulder: [0.3, 0.62, 0.24] as Three, upper: 0.32, lower: 0.34 },
} as const;

const paint = new THREE.Color();
const plain =
    (hex: number, dark = 0.7): Paint =>
    (_corner, normal) =>
        paint.setHex(hex).multiplyScalar(dark + (1 - dark) * (0.5 + 0.5 * normal.y));

const CORAL = 0xb85c48;
const CREAM = 0xd2c6aa;
const STEEL = 0x76828a;
const BRASS = 0xcc8a3e;
const CRAB = 0xb5714c;
const CLAW = 0xc4634a;
const INK = 0x1a1418;
const WHITE = 0xe8e6de;

const lump = (at: Three, radius: number, sides = 6) =>
    createLoft(
        [
            { at: [at[0], at[1] - radius * 0.5, at[2]], size: [radius, radius] },
            { at: [at[0], at[1] + radius * 0.5, at[2]], size: [radius, radius] },
        ],
        { up: [1, 0, 0], sides, start: radius * 0.5, end: radius * 0.5 },
    );
const rod = (from: Three, to: Three, thick: number, sides = 4) =>
    createLoft(
        [
            { at: from, size: [thick, thick] },
            { at: to, size: [thick, thick] },
        ],
        { up: [0.3, 0.2, 1], sides, start: 0, end: 0 },
    );

/** Every stiff part, each in the space of the bone that holds it. `hex` is its glow. */
export function createMenderShapes(hex: number) {
    const { claw, thigh, shin, pivot } = MENDER_FRAME;
    const round = (rings: readonly (readonly [y: number, radius: number])[], sides = 10) =>
        createUpright(
            rings.map(([y, radius]) => [y, 0, radius, radius, radius] as const),
            sides,
            { start: 0, end: 0 },
        );
    const lamps = Array.from({ length: 5 }, (_, index) => {
        const angle = ((index + 0.5) / 5) * Math.PI * 2;
        return paintPart(
            lump([Math.cos(angle) * 0.37, 1.1, Math.sin(angle) * 0.37], 0.055, 5),
            plain(hex, 0.9),
            { steady: 0.6, beating: 2.2 },
        );
    });
    const plaster = [1, -1].map((way) => {
        // Crossed, flat on its hull.
        const end = (part: number): Three => {
            const angle = -0.69 + 0.2 * part * way;
            return [Math.cos(angle) * 0.49, 0.83 + 0.1 * part, Math.sin(angle) * 0.49];
        };
        return paintPart(rod(end(-1), end(1), 0.036), plain(WHITE, 0.9));
    });
    const barnacles = (
        [
            [0.2, 0.62, 0.42, 0.06],
            [-0.42, 0.7, -0.25, 0.055],
        ] as const
    ).map(([x, y, z, size]) => paintPart(lump([x, y, z], size, 5), plain(0xa9a396)));
    const weed = [2.2, 2.7, 3.3, 3.8].map((angle, index) =>
        paintPart(
            createBlade(
                [Math.cos(angle) * 0.46, 0.75, Math.sin(angle) * 0.46],
                [Math.cos(angle) * 0.5, 0.3 - 0.06 * (index % 2), Math.sin(angle) * 0.5],
                0.09,
                [Math.cos(angle), 0, Math.sin(angle)],
            ),
            plain(0x4c7a4c),
        ),
    );
    const buoy = mergeShapes([
        paintPart(
            round([
                [0.44, 0.24],
                [0.56, 0.43],
                [0.72, 0.5],
                [0.94, 0.5],
                [1.06, 0.42],
                [1.2, 0.27],
            ]),
            (corner, _normal, { y }) =>
                paint
                    .setHex(y > 0.95 || y < 0.7 ? CORAL : CREAM)
                    .multiplyScalar(0.55 + 0.45 * ramp(corner.y, 0.4, 0.95)),
        ),
        ...lamps,
        ...plaster,
        ...barnacles,
        ...weed,
        // Two posts, before and behind the bell, so that it swings out at either side.
        ...[1, -1].flatMap((side) => [
            paintPart(rod([side * 0.25, 1.15, 0], [side * 0.3, 1.6, 0], 0.035), plain(STEEL)),
            paintPart(rod([side * 0.3, 1.58, 0], [side * 0.07, 2.02, 0], 0.035), plain(STEEL)),
        ]),
        paintPart(
            round(
                [
                    [1.98, 0.09],
                    [2.04, 0.16],
                    [2.18, 0.05],
                ],
                7,
            ),
            plain(CORAL),
        ),
    ]);
    const bell = mergeShapes([
        paintPart(
            createUpright(
                (
                    [
                        [-0.03, 0.06],
                        [-0.1, 0.14],
                        [-0.24, 0.18],
                        [-0.44, 0.23],
                        [-0.58, 0.32],
                        [-0.64, 0.32],
                    ] as const
                ).map(([y, radius]) => [y, 0, radius, radius, radius] as const),
                9,
                { start: 0.02, end: -0.12 },
            ),
            (_corner, normal, middle) =>
                normal.y < -0.4
                    ? paint.setHex(0x3a2818)
                    : paint
                          .setHex(BRASS)
                          .multiplyScalar(0.75 + 0.3 * normal.y + (middle.y < -0.56 ? 0.2 : 0)),
            { steady: 0.05, beating: 0.22 },
        ),
        paintPart(lump([0, -0.66, 0], 0.1), plain(hex, 0.9), { steady: 0.5, beating: 2 }),
    ]);
    const eye = mergeShapes([
        paintPart(rod([0, 0, 0], [0.2, 0.26, 0], 0.035, 5), plain(CRAB)),
        paintPart(lump([0.22, 0.32, 0], 0.115, 7), plain(WHITE, 0.8), { steady: 0.12 }),
        paintPart(lump([0.285, 0.355, 0], 0.07, 6), plain(INK, 0.9)),
    ]);

    const limb = (length: number, thick: readonly number[], end: number) =>
        createLoft(
            thick.map((size, index) => ({
                at: [(index / (thick.length - 1)) * (length - end), 0, 0] as Three,
                size: [size, size * 0.8] as const,
            })),
            { sides: 4, start: 0.02, end },
        );
    const upperLeg = () => paintPart(limb(thigh, [0.09, 0.08], 0.02), plain(CRAB));
    /** One of them wears a bandage: it mends itself, too. */
    const lowerLeg = (isMended: boolean) =>
        mergeShapes([
            paintPart(limb(shin, [0.08, 0.07, 0.035], 0.14), (corner, normal) =>
                paint
                    .setHex(CRAB)
                    .lerp(new THREE.Color(CREAM), 0.7 * ramp(corner.x, 0.5, 0.8))
                    .multiplyScalar(0.75 + 0.25 * normal.y),
            ),
            ...(isMended
                ? [
                      paintPart(
                          placeShape(limb(0.2, [0.1, 0.095], 0.01), [0.2, 0, 0]),
                          plain(WHITE, 0.85),
                      ),
                  ]
                : []),
        ]);
    const upperClaw = () => paintPart(limb(claw.upper, [0.075, 0.06], 0.02), plain(CRAB));
    /** Its forearm and pincers, a little open. */
    const lowerClaw = (size: number) =>
        paintPart(
            mergeShapes([
                limb(claw.lower * 0.6, [0.05, 0.07], 0.02),
                placeShape(
                    limb(0.2, [0.07, 0.15, 0.13], 0.03),
                    [claw.lower * 0.5, 0, 0],
                    [0, 0, 0],
                    size,
                ),
                placeShape(
                    limb(0.24, [0.075, 0.07], 0.12),
                    [claw.lower * 0.5 + 0.16 * size, 0.01, 0.07 * size],
                    [0, -0.25, 0],
                    size,
                ),
                placeShape(
                    limb(0.2, [0.055, 0.05], 0.1),
                    [claw.lower * 0.5 + 0.16 * size, 0.01, -0.07 * size],
                    [0, 0.4, 0],
                    size,
                ),
            ]),
            plain(CLAW),
        );
    /** One long along x, stretched to reach. */
    const rope = paintPart(rod([0, 0, 0], [1, 0, 0], 0.022, 3), plain(0xb09a70));

    // The gull that lives on it. From its feet up, and its wings from its shoulders to a side.
    const gull = mergeShapes([
        paintPart(
            createLoft(
                [
                    { at: [-0.13, 0.15, 0], size: [0.05, 0.05] },
                    { at: [0, 0.14, 0], size: [0.09, 0.1] },
                    { at: [0.13, 0.17, 0], size: [0.07, 0.07] },
                ],
                { sides: 6, start: 0.14, end: 0.04 },
            ),
            plain(WHITE, 0.65),
        ),
        paintPart(lump([0.16, 0.3, 0], 0.085), plain(WHITE, 0.75)),
        paintPart(rod([0.15, 0.16, 0], [0.16, 0.27, 0], 0.05, 5), plain(WHITE, 0.7)),
        paintPart(limbBeak(), plain(0xe0a040, 0.8)),
        ...[1, -1].map((side) =>
            paintPart(rod([0, 0, side * 0.04], [0, 0.08, side * 0.04], 0.012, 3), plain(0xe0a040)),
        ),
    ]);
    const wing = (side: number) =>
        paintPart(
            createLoft(
                [
                    { at: [0.02, 0, 0], size: [0.02, 0.09] },
                    { at: [0.02, 0.01, side * 0.17], size: [0.018, 0.08] },
                ],
                { sides: 4, start: 0, end: 0.16 },
            ),
            plain(0x9aa4ac),
        );
    return { pivot, buoy, bell, eye, upperLeg, lowerLeg, upperClaw, lowerClaw, rope, gull, wing };
}

const limbBeak = () =>
    createLoft(
        [
            { at: [0.23, 0.3, 0], size: [0.025, 0.025] },
            { at: [0.26, 0.295, 0], size: [0.022, 0.02] },
        ],
        {
            sides: 4,
            end: 0.07,
        },
    );
