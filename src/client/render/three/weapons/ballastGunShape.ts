import type { WornModel } from '../../renderer.ts';
import { BRASS, color, createBlock, darken, IRON } from '../garments/garmentShapes.ts';
import { mergeShapes } from '../loftShapes.ts';
import type { WeaponShape } from './weaponParts.ts';
import { createBar, createRod } from './weaponParts.ts';

/** How high the barrels lie over the hand, and how far each is from the middle. */
const HEIGHT = 0.05;
const ASIDE = 0.034;

/** Two lengths of ship's pipe side by side, sawn off, on a stock cut from a deck plank and bound with rope. */
export const createBallastGun = ({ color: hex, trim = 0x7a4a2c }: WornModel): WeaponShape => {
    const [pipe, wood] = [color(hex), color(trim)];
    const barrel = (side: 1 | -1) =>
        createRod(
            [
                [0.05, 0.036],
                [0.56, 0.032],
                [0.57, 0.041],
                [0.62, 0.043],
            ],
            pipe,
            8,
        ).translate(0, HEIGHT, ASIDE * side);
    /** What one looks into from the front. */
    const mouth = (side: 1 | -1) =>
        createRod(
            [
                [0.618, 0.03],
                [0.624, 0.03],
            ],
            darken(IRON, 0.3),
            8,
        ).translate(0, HEIGHT, ASIDE * side);
    const band = (x: number, paint: typeof pipe) =>
        createBlock([x, HEIGHT, 0], [0.026, 0.088, 0.152], paint);
    return {
        body: mergeShapes([
            barrel(1),
            barrel(-1),
            mouth(1),
            mouth(-1),
            band(0.46, BRASS),
            band(0.17, darken(IRON, 1.2)),
            // The box that it breaks open at, with the lever on top, and two hammers.
            createBlock([0.03, 0.04, 0], [0.13, 0.1, 0.11], darken(IRON, 1.1)),
            createBlock([0.02, 0.097, 0], [0.07, 0.016, 0.022], BRASS, [0, 0, -0.12]),
            createBlock([-0.03, 0.1, ASIDE], [0.018, 0.04, 0.018], IRON, [0, 0, 0.45]),
            createBlock([-0.03, 0.1, -ASIDE], [0.018, 0.04, 0.018], IRON, [0, 0, 0.45]),
            // Where the other hand is.
            createBlock([0.32, 0.012, 0], [0.24, 0.05, 0.092], wood),
            // Down from the hand to the shoulder.
            createBlock([-0.075, 0.0, 0], [0.13, 0.062, 0.05], wood, [0, 0, 0.3]),
            createBlock([-0.2, -0.045, 0], [0.18, 0.098, 0.056], wood, [0, 0, 0.2]),
            createBlock([-0.292, -0.064, 0], [0.018, 0.112, 0.062], darken(IRON, 0.8), [0, 0, 0.2]),
            // Rope around the thin part, so that it doesn't split any further.
            ...[-0.06, -0.085, -0.11].map((x) =>
                createBlock(
                    [x, 0.005 + (x + 0.075) * 0.3, 0],
                    [0.016, 0.072, 0.062],
                    color(0xb9a27a),
                    [0, 0, 0.3],
                ),
            ),
            createBar(
                [
                    [0.075, -0.012],
                    [0.06, -0.05],
                    [0.01, -0.052],
                    [-0.012, -0.022],
                ],
                0.006,
                IRON,
            ),
        ]),
    };
};
