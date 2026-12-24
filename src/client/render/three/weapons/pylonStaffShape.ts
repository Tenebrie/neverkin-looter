import * as THREE from 'three/webgpu';
import type { WornModel } from '../../renderer.ts';
import { color, darken, LEATHER, paintPlain } from '../garments/garmentShapes.ts';
import { createLoft, mergeShapes, paintShape } from '../loftShapes.ts';
import type { WeaponShape } from './weaponParts.ts';
import { createRod } from './weaponParts.ts';

const paint = new THREE.Color();
type Place = readonly [x: number, y: number, z: number];

/** A thin strut from one place to another. */
const createStrut = (from: Place, to: Place, radius: number, one: THREE.Color) =>
    paintShape(
        createLoft(
            [from, to].map((at) => ({ at: [...at], size: [radius, radius] })),
            { up: [0, 0.4, 1], sides: 4, start: 0, end: 0 },
        ),
        paintPlain(one),
    );

/** The arm of a pylon: a lattice of steel, brown insulators, and cable ends with lightning between them. */
export const createPylonStaff = ({ color: hex, trim = 0x7a3f24 }: WornModel): WeaponShape => {
    const [steel, glaze] = [color(hex), color(trim)];
    // Three rails that come together at both ends, and rungs that cross between them.
    const corner = (index: number, x: number): Place => {
        const around = ((index % 3) / 3) * Math.PI * 2;
        const wide = 0.018 + 0.024 * Math.max(0, 1 - Math.abs(x - 0.32) / 0.34);
        return [x, Math.cos(around) * wide, Math.sin(around) * wide];
    };
    const stops = [0.08, 0.2, 0.32, 0.44, 0.56];
    const lattice = [0, 1, 2].flatMap((rail) =>
        stops.slice(1).flatMap((x, step) => {
            const before = stops[step] ?? 0;
            return [
                createStrut(corner(rail, before), corner(rail, x), 0.009, steel),
                createStrut(corner(rail, before), corner(rail + 1, x), 0.006, darken(steel, 0.8)),
            ];
        }),
    );
    const discs = [0.6, 0.655, 0.71].map((x) =>
        createRod(
            [
                [x, 0.02],
                [x + 0.008, 0.062],
                [x + 0.022, 0.056],
                [x + 0.045, 0.02],
            ],
            glaze,
            9,
        ),
    );
    const cables = [0, 1, 2, 3].map((index) => {
        const around = (index / 4) * Math.PI * 2 + 0.4;
        const [y, z] = [Math.cos(around), Math.sin(around)];
        return paintShape(
            createLoft(
                [
                    { at: [0.75, y * 0.014, z * 0.014], size: [0.013, 0.013] },
                    { at: [0.85, y * 0.07, z * 0.07], size: [0.013, 0.013] },
                    { at: [0.96, y * 0.105, z * 0.105], size: [0.011, 0.011] },
                    { at: [1.03, y * 0.085, z * 0.085], size: [0.007, 0.007] },
                ],
                { up: [0, 0.3, 1], sides: 4, start: 0, end: 0.015 },
            ),
            paintPlain(darken(steel, 0.55)),
        );
    });
    // A jagged arc through the middle of the crown.
    const arc = paintShape(
        createLoft(
            [
                { at: [0.8, 0, 0], size: [0.01, 0.01] },
                { at: [0.86, 0.035, -0.02], size: [0.022, 0.022] },
                { at: [0.91, -0.03, 0.025], size: [0.024, 0.024] },
                { at: [0.96, 0.03, 0.01], size: [0.02, 0.02] },
                { at: [1.02, 0, 0], size: [0.008, 0.008] },
            ],
            { up: [0, 0.3, 1], sides: 4, start: 0.02, end: 0.05 },
        ),
        () => paint.setHex(0x9fd8ff).multiplyScalar(1.5),
        0,
    );
    return {
        body: mergeShapes([
            createRod(
                [
                    [-0.8, 0.012],
                    [-0.76, 0.024],
                    [0.1, 0.022],
                ],
                darken(steel, 0.75),
            ),
            createRod(
                [
                    [-0.14, 0.024],
                    [-0.13, 0.03],
                    [0.07, 0.03],
                    [0.08, 0.024],
                ],
                LEATHER,
            ),
            ...lattice,
            createRod(
                [
                    [0.55, 0.02],
                    [0.78, 0.018],
                ],
                darken(steel, 0.75),
            ),
            ...discs,
            ...cables,
        ]),
        shine: arc,
    };
};
