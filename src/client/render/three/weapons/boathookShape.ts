import type { WornModel } from '../../renderer.ts';
import { color, darken, paintPlain } from '../garments/garmentShapes.ts';
import { createLoft, mergeShapes, paintShape } from '../loftShapes.ts';
import type { WeaponShape } from './weaponParts.ts';
import { createRod } from './weaponParts.ts';

const WHITE = color(0xe8e2d4);
const RED = color(0xb23a32);

/** A boathook turned pike: a painted shaft, a long iron spike, and a hook that curls back from it. */
export const createBoathook = ({ color: hex, trim = 0x6a3f28 }: WornModel): WeaponShape => {
    const [iron, wood] = [color(hex), color(trim)];
    const ring = (x: number, paint: typeof WHITE) =>
        createRod(
            [
                [x, 0.03],
                [x + 0.002, 0.035],
                [x + 0.068, 0.035],
                [x + 0.07, 0.03],
            ],
            paint,
        );
    const hook = createLoft(
        [
            { at: [1.4, -0.02, 0], size: [0.022, 0.018] },
            { at: [1.5, -0.09, 0], size: [0.021, 0.017] },
            { at: [1.48, -0.18, 0], size: [0.018, 0.015] },
            { at: [1.37, -0.205, 0], size: [0.013, 0.011] },
        ],
        { up: [0, 0, 1], sides: 5, start: 0, end: 0.07 },
    );
    return {
        body: mergeShapes([
            createRod(
                [
                    [-0.68, 0.022],
                    [-0.2, 0.028],
                    [0.6, 0.031],
                    [1.36, 0.027],
                ],
                wood,
            ),
            ring(0.86, WHITE),
            ring(0.94, RED),
            ring(1.02, WHITE),
            createRod(
                [
                    [1.24, 0.03],
                    [1.25, 0.042],
                    [1.4, 0.04],
                    [1.46, 0.03],
                ],
                darken(iron, 0.8),
            ),
            createRod(
                [
                    [1.44, 0.03],
                    [1.62, 0.026],
                    [1.86, 0.001],
                ],
                iron,
                4,
            ),
            paintShape(hook, paintPlain(iron)),
        ]),
    };
};
