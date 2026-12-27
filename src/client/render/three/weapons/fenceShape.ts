import * as THREE from 'three/webgpu';
import type { WornModel } from '../../renderer.ts';
import { color, darken, IRON, paintPlain, SQUARE } from '../garments/garmentShapes.ts';
import type { Paint, Ring } from '../loftShapes.ts';
import { createBlade, createLoft, mergeShapes, paintShape, placeShape } from '../loftShapes.ts';
import type { WeaponShape } from './weaponParts.ts';

const SOIL = color(0x4b3527);
const GRASS = color(0x68803c);
const WIRE = color(0x8a8f94);
const PETALS = color(0xe0b83a);

/** The lower rail, below the upper one, which is what it is held by. */
const LOWER = -0.42;
/** Where the ground was. */
const GROUND = -0.68;
/** Half as thick as a rail and as a picket. Those are nailed to the front of it, a little into the wood. */
const RAIL = 0.027;
const BOARD = 0.016;
const FRONT = RAIL + BOARD - 0.003;

const paint = new THREE.Color();

interface Picket {
    x: number;
    /** How far up it goes. */
    top: number;
    /** In radians. */
    leans: number;
    /** Below this, its paint has come off. */
    bare: number;
    isBroken?: boolean;
}

/** No two alike: one hangs askew, and one has lost its point. */
const PICKETS: readonly Picket[] = [
    { x: 0.66, top: 0.36, leans: 0.05, bare: -0.5 },
    { x: 0.93, top: 0.4, leans: -0.06, bare: -0.25 },
    { x: 1.2, top: 0.16, leans: 0.03, bare: 0.02, isBroken: true },
    { x: 1.47, top: 0.37, leans: -0.03, bare: -0.45 },
    { x: 1.76, top: 0.42, leans: -0.17, bare: -0.3 },
];

/** A board as wide along x as twice `wide`, through places above each other. */
const createBoard = (rings: readonly (readonly [y: number, wide: number])[], how: Paint) =>
    paintShape(
        createLoft(
            rings.map(([y, wide]) => ({
                at: [0, y, 0],
                size: [wide * Math.SQRT2, BOARD * Math.SQRT2],
            })),
            { up: [1, 0, 0], angles: SQUARE, start: 0, end: 0 },
        ),
        how,
        0.06,
    );

function createPicket(
    { x, top, leans, bare, isBroken = false }: Picket,
    white: THREE.Color,
    wood: THREE.Color,
) {
    const foot = GROUND - 0.1;
    const how: Paint = (_corner, normal, middle) =>
        paint
            .copy(middle.y < bare || normal.y > 0.95 ? wood : white)
            .multiplyScalar(0.86 + 0.14 * normal.z);
    const board = createBoard(
        [
            [foot, 0.07],
            [bare, 0.072],
            [top - 0.13, 0.072],
            [top, isBroken ? 0.05 : 0.006],
        ],
        how,
    );
    const parts = [board];
    // What is left where it snapped.
    if (isBroken)
        for (const [at, tall] of [
            [-0.035, 0.1],
            [0.02, 0.05],
        ] as const)
            parts.push(
                placeShape(
                    createBoard(
                        [
                            [top - 0.02, 0.016],
                            [top + tall, 0.002],
                        ],
                        (_corner, normal) => paint.copy(wood).multiplyScalar(1 + 0.2 * normal.z),
                    ),
                    [at, 0, 0.001],
                    [0, 0, 0],
                    [1, 1, 0.8],
                ),
            );
    // Askew around where the upper nail holds it.
    return parts.map((part) => placeShape(part, [x, 0, FRONT], [0, 0, leans]));
}

const createRail = (rings: readonly Ring[], wood: THREE.Color) =>
    paintShape(
        createLoft(rings, { angles: SQUARE, start: 0, end: 0.03 }),
        (_corner, normal) => paint.copy(wood).multiplyScalar(0.85 + 0.2 * normal.y),
        0.05,
    );
const beam = (x: number, y: number, z = 0): Ring => ({
    at: [x, y, z],
    size: [0.042 * Math.SQRT2, RAIL * Math.SQRT2],
});

const createNail = (x: number, y: number) =>
    placeShape(
        paintShape(
            createLoft(
                [
                    { at: [0, 0, -0.012], size: [0.013, 0.013] },
                    { at: [0, 0, 0.007], size: [0.015, 0.015] },
                ],
                { sides: 6, start: 0, end: 0.004 },
            ),
            paintPlain(IRON),
        ),
        [x, y, FRONT + BOARD],
    );

const createWire = (places: readonly Ring['at'][]) =>
    paintShape(
        createLoft(
            places.map((at) => ({ at, size: [0.008, 0.008] })),
            { up: [0, 0, 1], sides: 4, start: 0, end: 0 },
        ),
        paintPlain(WIRE),
    );

/** The ground that came along: turf on top, soil below, and a few roots that hang out of it. */
function createEarth(): THREE.BufferGeometry[] {
    const turf: Paint = (corner, normal) =>
        normal.y > 0.45
            ? paint.copy(GRASS).multiplyScalar(0.75 + 0.3 * normal.y)
            : paint
                  .copy(SOIL)
                  .multiplyScalar(0.95 + 0.3 * normal.y + Math.min(0, corner.y - GROUND) * 0.8);
    const lump = (
        rings: readonly (readonly [x: number, up: number, down: number, wide: number])[],
    ) =>
        paintShape(
            createLoft(
                rings.map(([x, up, down, wide], index) => ({
                    at: [x, GROUND - 0.06, 0.02 + (index % 2 === 0 ? 0.015 : -0.015)],
                    size: [up, wide],
                    below: down,
                })),
                { sides: 7, start: 0.05, end: 0.06 },
            ),
            turf,
            0.09,
        );
    const root = (x: number, z: number, long: number) =>
        paintShape(
            createLoft(
                [
                    { at: [x, GROUND - 0.2, z], size: [0.012, 0.012] },
                    { at: [x + 0.03, GROUND - 0.26 - long / 2, z], size: [0.009, 0.009] },
                    { at: [x - 0.01, GROUND - 0.26 - long, z + 0.02], size: [0.003, 0.003] },
                ],
                { up: [1, 0, 0], sides: 4, start: 0, end: 0 },
            ),
            paintPlain(darken(SOIL, 1.5)),
        );
    const blade = (index: number) => {
        const x = 0.56 + index * 0.066;
        const z = index % 2 === 0 ? 0.11 : -0.07;
        const lean = ((index * 37) % 11) / 11 - 0.5;
        const tall = 0.12 + ((index * 53) % 13) / 110;
        const at = [x, GROUND + 0.01, z] as const;
        return paintShape(
            createBlade(at, [x + lean * 0.12, GROUND + tall, z * 1.35], 0.022, [0, 0, 1]),
            (corner) => paint.copy(GRASS).multiplyScalar(0.8 + 3 * Math.max(0, corner.y - GROUND)),
        );
    };
    return [
        lump([
            [0.54, 0.05, 0.07, 0.08],
            [0.72, 0.08, 0.16, 0.14],
            [0.98, 0.09, 0.25, 0.18],
            [1.22, 0.075, 0.21, 0.165],
            [1.48, 0.09, 0.27, 0.19],
            [1.7, 0.075, 0.15, 0.15],
            [1.86, 0.045, 0.06, 0.08],
        ]),
        ...[root(0.9, 0.05, 0.12), root(1.16, -0.05, 0.17), root(1.5, 0.03, 0.1)],
        ...Array.from({ length: 19 }, (_, index) => blade(index)),
        // A dandelion, which hasn't noticed anything.
        paintShape(
            createLoft(
                [
                    { at: [1.34, GROUND, 0.12], size: [0.006, 0.006] },
                    { at: [1.35, GROUND + 0.2, 0.15], size: [0.005, 0.005] },
                ],
                { up: [1, 0, 0], sides: 4 },
            ),
            paintPlain(GRASS),
        ),
        paintShape(
            createLoft(
                [
                    { at: [1.35, GROUND + 0.195, 0.15], size: [0.015, 0.015] },
                    { at: [1.35, GROUND + 0.22, 0.152], size: [0.036, 0.036] },
                ],
                { up: [1, 0, 0], sides: 7, start: 0, end: 0.012 },
            ),
            paintPlain(PETALS),
        ),
    ];
}

/** A few metres of somebody's garden fence, held by the end of its upper rail, with the ground it stood in. */
export const createFence = ({ color: hex, trim = 0x7a5a3c }: WornModel): WeaponShape => {
    const [white, wood] = [color(hex), color(trim)];
    return {
        body: mergeShapes([
            createRail([beam(-0.3, 0), beam(0.5, 0.004), beam(1.2, -0.012), beam(1.9, 0.01)], wood),
            // It broke off sooner.
            createRail([beam(0.5, LOWER - 0.02), beam(1.2, LOWER), beam(1.94, LOWER + 0.03)], wood),
            ...PICKETS.flatMap((picket) => [
                ...createPicket(picket, white, wood),
                createNail(picket.x, 0),
                createNail(picket.x - Math.sin(picket.leans) * LOWER, LOWER),
            ]),
            // From picket to picket, and around the last one to a loose end.
            createWire([
                [0.6, -0.19, 0.075],
                [0.8, -0.24, 0.085],
                [0.95, -0.19, 0.075],
                [1.2, -0.27, 0.09],
                [1.46, -0.2, 0.075],
                [1.62, -0.25, 0.085],
                [1.82, -0.16, 0.075],
                [1.9, -0.17, 0.02],
                [1.84, -0.13, -0.05],
                [1.98, -0.02, -0.04],
                [2.06, 0.06, 0.04],
                [2.0, 0.13, 0.08],
                [1.94, 0.08, 0.1],
            ]),
            ...createEarth(),
        ]),
    };
};
