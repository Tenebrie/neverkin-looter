import type * as THREE from 'three/webgpu';
import type { WornModel } from '../../renderer.ts';
import { BRASS, color, darken, paintPlain } from '../garments/garmentShapes.ts';
import { createLoft, mergeShapes, paintShape } from '../loftShapes.ts';
import type { WeaponShape } from './weaponParts.ts';
import { createBar, createRod, paintSteel } from './weaponParts.ts';

/** Thread wound around a shaft from one place to another, as thick as it is far from the middle. */
function createWinding(
    [from, to]: readonly [number, number],
    [radius, thick]: readonly [number, number],
    turns: number,
    one: THREE.Color,
): THREE.BufferGeometry {
    const count = Math.round(turns * 6);
    return paintShape(
        createLoft(
            Array.from({ length: count + 1 }, (_, index) => {
                const angle = (index / 6) * Math.PI * 2;
                return {
                    at: [
                        from + ((to - from) * index) / count,
                        Math.cos(angle) * radius,
                        Math.sin(angle) * radius,
                    ] as const,
                    size: [thick, thick] as const,
                };
            }),
            { up: [1, 0, 0], sides: 4, start: 0, end: 0 },
        ),
        paintPlain(one),
    );
}

/** The loop at the end that thread goes through, as two bars side by side. */
const createEye = (from: number, to: number, wide: number, thick: number, one: THREE.Color) => {
    const middle = (from + to) / 2;
    return [-1, 1].map((side) =>
        createBar(
            [
                [from, 0],
                [from + (middle - from) * 0.45, side * wide],
                [to - (to - middle) * 0.45, side * wide],
                [to, 0],
            ],
            thick,
            one,
        ),
    );
};

/** As long as a forearm and a hand, with pale silk still in its eye. */
export const createSilverNeedle = ({ color: hex, trim = 0xd9d2c4 }: WornModel): WeaponShape => {
    const [silver, silk] = [color(hex), color(trim)];
    return {
        body: mergeShapes([
            paintShape(
                createLoft(
                    [
                        { at: [-0.13, 0, 0], size: [0.02, 0.017] },
                        { at: [0.12, 0, 0], size: [0.022, 0.019] },
                        { at: [0.16, 0.002, 0], size: [0.024, 0.018] },
                        { at: [0.42, 0.01, 0], size: [0.012, 0.009] },
                    ],
                    { sides: 4, start: 0, end: 0.14 },
                ),
                paintSteel(silver),
            ),
            ...createEye(-0.24, -0.12, 0.024, 0.0085, darken(silver, 0.8)),
            createWinding([-0.13, 0.11], [0.022, 0.0065], 6, silk),
            createBar(
                [
                    [-0.16, -0.02],
                    [-0.15, -0.09],
                    [-0.19, -0.17],
                    [-0.175, -0.25],
                ],
                0.007,
                silk,
            ),
        ]),
    };
};

/** For canvas and leather: a three-sided blade in blued steel, a brass eye and a tarred red cord. */
export const createSailNeedle = ({ color: hex, trim = 0x8c2420 }: WornModel): WeaponShape => {
    const [steel, cord] = [color(hex), color(trim)];
    const brass = darken(BRASS, 1.25);
    return {
        body: mergeShapes([
            paintShape(
                createLoft(
                    [
                        { at: [0.08, 0, 0], size: [0.03, 0.026] },
                        { at: [0.13, 0, 0], size: [0.05, 0.034] },
                        { at: [0.4, 0.006, 0], size: [0.034, 0.02] },
                    ],
                    { angles: [0.5, Math.PI, Math.PI * 2 - 0.5], start: 0, end: 0.13 },
                ),
                paintSteel(steel),
            ),
            createRod(
                [
                    [-0.12, 0.022],
                    [0.09, 0.024],
                ],
                darken(cord, 0.7),
            ),
            createWinding([-0.115, 0.085], [0.024, 0.013], 7, cord),
            ...createEye(-0.26, -0.11, 0.04, 0.015, brass),
            createBar(
                [
                    [-0.2, -0.04],
                    [-0.17, -0.1],
                    [-0.2, -0.2],
                    [-0.18, -0.3],
                ],
                0.01,
                cord,
            ),
        ]),
    };
};
