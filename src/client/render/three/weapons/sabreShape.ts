import type { WornModel } from '../../renderer.ts';
import { color, createBlock, darken } from '../garments/garmentShapes.ts';
import { createLoft, mergeShapes, paintShape } from '../loftShapes.ts';
import type { WeaponShape } from './weaponParts.ts';
import { createRod, paintSteel } from './weaponParts.ts';

/** An officer's sabre: slender and well curved, with a gilded bow around the fingers. */
export const createSabre = ({ color: hex, trim = 0xc49a45 }: WornModel): WeaponShape => {
    const [steel, gold] = [color(hex), color(trim)];
    const blade = createLoft(
        [
            { at: [0.07, 0, 0], size: [0.026, 0.01] },
            { at: [0.28, -0.012, 0], size: [0.026, 0.01] },
            { at: [0.5, 0.012, 0], size: [0.027, 0.009] },
            { at: [0.68, 0.068, 0], size: [0.028, 0.008] },
            { at: [0.8, 0.13, 0], size: [0.02, 0.006] },
        ],
        // A thick back, and an edge below.
        { angles: [0.5, Math.PI, Math.PI * 2 - 0.5], start: 0, end: 0.09 },
    );
    return {
        body: mergeShapes([
            paintShape(blade, paintSteel(steel)),
            createBlock([0.068, 0, 0], [0.01, 0.062, 0.028], gold),
            // The bow: down from the guard, back along the fingers and up to the pommel.
            createBlock([0.04, -0.075, 0], [0.032, 0.008, 0.012], gold, [0, 0, 0.75]),
            createBlock([-0.025, -0.088, 0], [0.044, 0.008, 0.012], gold, [0, 0, -0.12]),
            createBlock([-0.084, -0.05, 0], [0.036, 0.008, 0.012], gold, [0, 0, -1.05]),
            createRod(
                [
                    [-0.08, 0.017],
                    [-0.03, 0.022],
                    [0.06, 0.018],
                ],
                darken(steel, 0.22),
            ),
            createRod(
                [
                    [-0.112, 0.014],
                    [-0.096, 0.027],
                    [-0.076, 0.02],
                ],
                gold,
            ),
        ]),
    };
};
