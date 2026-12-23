import * as THREE from 'three/webgpu';
import type { WeaponName, WornModel } from '../renderer.ts';
import {
    BRASS,
    color,
    createBlock,
    darken,
    IRON,
    LEATHER,
    paintPlain,
} from './garments/garmentShapes.ts';
import type { Paint } from './loftShapes.ts';
import { createLoft, mergeShapes, mute, paintShape, placeShape } from './loftShapes.ts';
import type { Held } from './weaponHands.ts';

/** Weapons as they are held: the grip at the origin, and the point or the muzzle along x. */

interface WeaponShape {
    /** Painted, and lit by the light around it. */
    body: THREE.BufferGeometry;
    /** Shines by itself. */
    shine?: THREE.BufferGeometry;
}

interface WeaponModel extends Held {
    create(model: WornModel): WeaponShape;
}

const paint = new THREE.Color();
/** Steel, brighter along the edge below and where it looks up. */
const paintSteel =
    (steel: THREE.Color): Paint =>
    (corner, normal) =>
        paint.copy(steel).multiplyScalar(0.8 + 0.3 * normal.y + (corner.y < -0.02 ? 0.35 : 0));

/** A round rod from one place to the next, by how far along x and how thick. */
const createRod = (
    points: readonly (readonly [x: number, radius: number])[],
    one: THREE.Color,
    sides = 6,
) =>
    paintShape(
        createLoft(
            points.map(([x, radius]) => ({ at: [x, 0, 0], size: [radius, radius] })),
            { sides, start: 0, end: 0 },
        ),
        paintPlain(one),
    );

/** A cutlass: a broad, curved blade, and a brass bowl around the hand. */
const createSword = ({ color: hex, trim = 0x9c7a42 }: WornModel): WeaponShape => {
    const [steel, brass] = [color(hex), color(trim)];
    const blade = createLoft(
        [
            { at: [0.08, 0, 0], size: [0.03, 0.011] },
            { at: [0.3, 0.004, 0], size: [0.032, 0.011] },
            { at: [0.52, 0.026, 0], size: [0.038, 0.01] },
            { at: [0.68, 0.062, 0], size: [0.036, 0.008] },
        ],
        // A thick back, and an edge below.
        { angles: [0.5, Math.PI, Math.PI * 2 - 0.5], start: 0, end: 0.12 },
    );
    const bowl = createLoft(
        [
            { at: [0.05, -0.01, 0], size: [0.04, 0.045], below: 0.07 },
            { at: [0.085, -0.005, 0], size: [0.055, 0.06], below: 0.085 },
        ],
        { sides: 7, start: 0.02, end: 0 },
    );
    return {
        body: mergeShapes([
            paintShape(blade, paintSteel(steel)),
            paintShape(bowl, paintPlain(brass)),
            // From the bowl back to the pommel, around the fingers.
            createBlock([-0.005, -0.075, 0], [0.075, 0.009, 0.014], brass, [0, 0, 0.12]),
            createRod(
                [
                    [-0.075, 0.018],
                    [0, 0.021],
                    [0.06, 0.018],
                ],
                LEATHER,
            ),
            createRod(
                [
                    [-0.105, 0.016],
                    [-0.09, 0.028],
                    [-0.072, 0.02],
                ],
                brass,
            ),
        ]),
    };
};

/** A flat blade with its edge below, through the given places: how far along, and from where to where up. */
const createPlate = (
    outline: readonly (readonly [x: number, below: number, above: number])[],
    thick: number,
    steel: THREE.Color,
) =>
    paintShape(
        createLoft(
            outline.map(([x, below, above]) => ({
                at: [x, (below + above) / 2, 0],
                size: [(above - below) / 2, thick],
            })),
            // A flat back, and an edge below.
            { angles: [0.35, Math.PI, Math.PI * 2 - 0.35], start: 0, end: 0 },
        ),
        paintSteel(steel),
    );

/** A hatchet: a wooden handle, and a head that flares down to its edge. */
const createAxe = ({ color: hex, trim = 0x7a5a3a }: WornModel): WeaponShape => {
    const [steel, wood] = [color(hex), color(trim)];
    // From the back of the head down to the edge, which gets longer on the way.
    const head = createLoft(
        [
            { at: [0.47, 0.06, 0], size: [0.034, 0.024] },
            { at: [0.47, -0.03, 0], size: [0.036, 0.022] },
            { at: [0.465, -0.12, 0], size: [0.06, 0.012] },
            { at: [0.455, -0.18, 0], size: [0.095, 0.003] },
        ],
        { up: [1, 0, 0], sides: 4, start: 0, end: 0 },
    );
    return {
        body: mergeShapes([
            createRod(
                [
                    [-0.13, 0.026],
                    [-0.1, 0.022],
                    [0.2, 0.018],
                    [0.52, 0.021],
                ],
                wood,
            ),
            createRod(
                [
                    [-0.07, 0.027],
                    [0.06, 0.025],
                ],
                LEATHER,
            ),
            paintShape(head, (corner, normal) =>
                paint
                    .copy(steel)
                    .multiplyScalar(0.8 + 0.25 * normal.y + (corner.y < -0.14 ? 0.4 : 0)),
            ),
        ]),
    };
};

/** A butcher's: as good as a rectangle, on a handle wrapped in tape. */
const createCleaver = ({ color: hex, trim = 0x232024 }: WornModel): WeaponShape => {
    const [steel, tape] = [color(hex), color(trim)];
    return {
        body: mergeShapes([
            createPlate(
                [
                    [0.08, -0.04, 0.03],
                    [0.11, -0.15, 0.04],
                    [0.4, -0.16, 0.045],
                    [0.42, -0.14, 0.03],
                ],
                0.013,
                steel,
            ),
            createRod(
                [
                    [-0.1, 0.022],
                    [-0.08, 0.027],
                    [0.06, 0.022],
                    [0.09, 0.02],
                ],
                tape,
            ),
        ]),
    };
};

/** A short kitchen knife. */
const createKnife = ({ color: hex, trim = 0x5a4030 }: WornModel): WeaponShape => {
    const [steel, wood] = [color(hex), color(trim)];
    return {
        body: mergeShapes([
            createPlate(
                [
                    [0.06, -0.022, 0.022],
                    [0.09, -0.035, 0.024],
                    [0.24, -0.026, 0.022],
                    [0.34, 0.01, 0.016],
                ],
                0.008,
                steel,
            ),
            createRod(
                [
                    [-0.09, 0.018],
                    [-0.07, 0.024],
                    [0.03, 0.02],
                    [0.06, 0.022],
                ],
                wood,
            ),
        ]),
    };
};

/** A long shaft bound under a leaf-shaped point, held near its end. */
const createSpear = ({ color: hex, trim = 0x5a4632 }: WornModel): WeaponShape => {
    const [leaf, wood] = [mute(hex, 0.6, 0.8), color(trim)];
    const head = createLoft(
        [
            { at: [1.42, 0, 0], size: [0.022, 0.012] },
            { at: [1.52, 0, 0], size: [0.085, 0.022] },
            { at: [1.68, 0, 0], size: [0.055, 0.016] },
        ],
        { sides: 4, start: 0, end: 0.18 },
    );
    return {
        body: mergeShapes([
            createRod(
                [
                    [-0.66, 0.02],
                    [-0.2, 0.026],
                    [0.6, 0.03],
                    [1.44, 0.024],
                ],
                wood,
                5,
            ),
            createRod(
                [
                    [1.33, 0.03],
                    [1.34, 0.04],
                    [1.41, 0.038],
                    [1.42, 0.026],
                ],
                leaf,
                5,
            ),
            paintShape(head, (_corner, normal) =>
                paint.copy(leaf).multiplyScalar(1.5 * (0.8 + 0.3 * normal.y)),
            ),
        ]),
    };
};

/** A fat flare pistol: a wide barrel, and an ember in its mouth. */
const createHandgun = ({ color: hex, trim = 0x2a2622 }: WornModel): WeaponShape => {
    const [plastic, tape] = [color(hex), color(trim)];
    const barrel = placeShape(
        createRod(
            [
                [-0.03, 0.03],
                [0, 0.036],
                [0.17, 0.036],
                [0.18, 0.048],
                [0.24, 0.05],
            ],
            plastic,
            8,
        ),
        [0, 0.055, 0],
    );
    const ember = placeShape(
        createRod(
            [
                [0.236, 0.034],
                [0.243, 0.034],
            ],
            color(0xff8a4a),
            8,
        ),
        [0, 0.055, 0],
    );
    return {
        body: mergeShapes([
            barrel,
            createBlock([-0.012, -0.012, 0], [0.024, 0.052, 0.017], tape, [0, 0, -0.28]),
            createBlock([0.045, 0.008, 0], [0.03, 0.006, 0.008], darken(plastic, 0.6)),
            createBlock([0.07, 0.02, 0], [0.005, 0.016, 0.008], darken(plastic, 0.6)),
            createBlock([-0.035, 0.092, 0], [0.012, 0.018, 0.008], IRON, [0, 0, 0.4]),
            createRod(
                [
                    [-0.042, 0.032],
                    [-0.03, 0.032],
                ],
                BRASS,
                8,
            ).translate(0, 0.055, 0),
        ]),
        shine: ember,
    };
};

/** A ship's lightning rod: wood, a coil of copper, and a spark caught between three prongs. */
const createStaff = ({ color: hex, trim = 0xa05a34 }: WornModel): WeaponShape => {
    const [wood, copper] = [color(hex), color(trim)];
    const coils = [0.5, 0.56, 0.62, 0.68].map((x) =>
        createRod(
            [
                [x, 0.026],
                [x + 0.015, 0.042],
                [x + 0.03, 0.026],
            ],
            copper,
            7,
        ),
    );
    const prongs = [0, 1, 2].map((index) => {
        const around = (index / 3) * Math.PI * 2;
        const [y, z] = [Math.cos(around), Math.sin(around)];
        const shape = createLoft(
            [
                { at: [0.74, y * 0.018, z * 0.018], size: [0.013, 0.013] },
                { at: [0.83, y * 0.085, z * 0.085], size: [0.014, 0.014] },
                { at: [0.94, y * 0.08, z * 0.08], size: [0.011, 0.011] },
                { at: [1.02, y * 0.03, z * 0.03], size: [0.006, 0.006] },
            ],
            { up: [0, 0.3, 1], sides: 4, start: 0, end: 0.02 },
        );
        return paintShape(shape, paintPlain(darken(copper, 1.1)));
    });
    const spark = paintShape(
        createLoft(
            [
                { at: [0.85, 0, 0], size: [0.012, 0.012] },
                { at: [0.9, 0, 0], size: [0.042, 0.042] },
                { at: [0.95, 0, 0], size: [0.014, 0.014] },
            ],
            { sides: 5, start: 0.02, end: 0.03 },
        ),
        () => paint.setHex(0xbfe8ff).multiplyScalar(1.4),
        0,
    );
    return {
        body: mergeShapes([
            createRod(
                [
                    [-0.78, 0.018],
                    [-0.74, 0.027],
                    [0, 0.024],
                    [0.5, 0.027],
                    [0.76, 0.024],
                ],
                wood,
            ),
            createRod(
                [
                    [-0.82, 0.014],
                    [-0.72, 0.03],
                ],
                IRON,
            ),
            ...coils,
            ...prongs,
        ]),
        shine: spark,
    };
};

export const weaponModels: Readonly<Record<WeaponName, WeaponModel>> = {
    sword: { grip: 'blade', second: [-0.09, 0, 0], create: createSword },
    axe: { grip: 'blade', second: [-0.09, 0, 0], create: createAxe },
    cleaver: { grip: 'blade', second: [-0.08, 0, 0], create: createCleaver },
    knife: { grip: 'blade', second: [-0.07, 0, 0], create: createKnife },
    spear: { grip: 'pole', second: [0.62, 0, 0], create: createSpear },
    handgun: { grip: 'handgun', second: [0.01, -0.05, -0.02], create: createHandgun },
    staff: { grip: 'staff', second: [-0.32, 0, 0], create: createStaff },
};
