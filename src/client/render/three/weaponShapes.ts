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
import type { FreeHand } from './freeHand.ts';
import { createLoft, mergeShapes, mute, paintShape, placeShape } from './loftShapes.ts';
import { createBallastGun } from './weapons/ballastGunShape.ts';
import { createBoathook } from './weapons/boathookShape.ts';
import { createFence } from './weapons/fenceShape.ts';
import { createGildedArcana, createTarotDeck } from './weapons/deckShapes.ts';
import { createSailNeedle, createSilverNeedle } from './weapons/needleShapes.ts';
import { createPylonStaff } from './weapons/pylonStaffShape.ts';
import { createOverlock, createRapier, createSwordcane } from './weapons/rapierShapes.ts';
import { createRivetGun } from './weapons/rivetGunShape.ts';
import { createSabre } from './weapons/sabreShape.ts';
import type { WeaponShape } from './weapons/weaponParts.ts';
import { createBar, createPlate, createRod, paintSteel } from './weapons/weaponParts.ts';
import type { Held } from './weaponHands.ts';

/** Weapons as they are held: the grip at the origin, and the point or the muzzle along x. */

const paint = new THREE.Color();

interface WeaponModel extends Omit<Held, 'behind' | 'open' | 'freeHand'> {
    freeHand: FreeHand;
    create(model: WornModel): WeaponShape;
}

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
            createBar(
                [
                    [0.055, -0.075],
                    [0.01, -0.1],
                    [-0.045, -0.095],
                    [-0.082, -0.06],
                    [-0.092, -0.012],
                ],
                0.01,
                brass,
            ),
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

/** A long shaft bound under a leaf-shaped point, held near its end. */
export const createSpear = ({ color: hex, trim = 0x5a4632 }: WornModel): WeaponShape => {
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
    sword: { grip: 'blade', freeHand: 'behindBack', second: [-0.09, 0, 0], create: createSword },
    sabre: { grip: 'blade', freeHand: 'behindBack', second: [-0.09, 0, 0], create: createSabre },
    rapier: { grip: 'blade', freeHand: 'behindBack', second: [-0.09, 0, 0], create: createRapier },
    swordcane: {
        grip: 'blade',
        freeHand: 'behindBack',
        second: [-0.09, 0, 0],
        create: createSwordcane,
    },
    overlock: {
        grip: 'blade',
        freeHand: 'behindBack',
        second: [-0.09, 0, 0],
        create: createOverlock,
    },
    cleaver: {
        grip: 'blade',
        freeHand: 'behindBack',
        second: [-0.08, 0, 0],
        create: createCleaver,
    },
    fence: { grip: 'pole', freeHand: 'onWeapon', second: [0.4, 0, 0], create: createFence },
    spear: { grip: 'pole', freeHand: 'onWeapon', second: [0.62, 0, 0], create: createSpear },
    boathook: { grip: 'pole', freeHand: 'onWeapon', second: [0.62, 0, 0], create: createBoathook },
    handgun: {
        grip: 'handgun',
        freeHand: 'behindBack',
        second: [0.01, -0.05, -0.02],
        create: createHandgun,
    },
    rivetGun: {
        grip: 'handgun',
        freeHand: 'behindBack',
        second: [0.01, -0.05, -0.02],
        create: createRivetGun,
    },
    ballastGun: {
        grip: 'longGun',
        freeHand: 'onWeapon',
        second: [0.34, 0.02, 0],
        create: createBallastGun,
    },
    staff: { grip: 'staff', freeHand: 'atSide', second: [-0.32, 0, 0], create: createStaff },
    pylonStaff: {
        grip: 'staff',
        freeHand: 'atSide',
        second: [-0.32, 0, 0],
        create: createPylonStaff,
    },
    tarotDeck: {
        grip: 'deck',
        freeHand: 'atSide',
        second: [-0.02, -0.04, 0],
        create: createTarotDeck,
    },
    gildedArcana: {
        grip: 'deck',
        freeHand: 'atSide',
        second: [-0.02, -0.04, 0],
        create: createGildedArcana,
    },
    silverNeedle: {
        grip: 'needle',
        freeHand: 'atSide',
        second: [-0.09, 0, 0],
        create: createSilverNeedle,
    },
    sailmakersNeedle: {
        grip: 'needle',
        freeHand: 'atSide',
        second: [-0.09, 0, 0],
        create: createSailNeedle,
    },
};
