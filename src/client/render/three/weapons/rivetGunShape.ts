import type { WornModel } from '../../renderer.ts';
import { BRASS, color, createBlock, darken, IRON } from '../garments/garmentShapes.ts';
import { mergeShapes, placeShape } from '../loftShapes.ts';
import type { WeaponShape } from './weaponParts.ts';
import { createRod } from './weaponParts.ts';

/** How high the barrel lies over the hand. */
const HEIGHT = 0.065;

/** A shipyard's rivet gun: a stout painted body, a ribbed barrel, and a rivet glowing in its mouth. */
export const createRivetGun = ({ color: hex, trim = 0x4a3626 }: WornModel): WeaponShape => {
    const [painted, leather] = [color(hex), color(trim)];
    const gauge = darken(BRASS, 1.5);
    const along = (points: Parameters<typeof createRod>[0], paint: typeof painted, sides = 8) =>
        placeShape(createRod(points, paint, sides), [0, HEIGHT, 0]);
    const ribs = [0.15, 0.185, 0.22].map((x) =>
        along(
            [
                [x, 0.03],
                [x + 0.004, 0.042],
                [x + 0.016, 0.042],
                [x + 0.02, 0.03],
            ],
            darken(IRON, 1.2),
        ),
    );
    return {
        body: mergeShapes([
            along(
                [
                    [-0.075, 0.03],
                    [-0.06, 0.05],
                    [0.1, 0.05],
                    [0.125, 0.034],
                ],
                painted,
            ),
            along(
                [
                    [0.12, 0.03],
                    [0.27, 0.03],
                    [0.275, 0.038],
                    [0.3, 0.036],
                ],
                IRON,
            ),
            ...ribs,
            // The gauge on top.
            createBlock([0.02, HEIGHT + 0.055, 0], [0.022, 0.03, 0.022], gauge),
            createBlock([0.02, HEIGHT + 0.088, 0], [0.026, 0.05, 0.05], gauge),
            createBlock([-0.012, -0.015, 0], [0.026, 0.056, 0.019], leather, [0, 0, -0.28]),
            createBlock([0.05, 0.006, 0], [0.032, 0.006, 0.009], darken(painted, 0.6)),
            createBlock([0.072, 0.018, 0], [0.006, 0.02, 0.009], darken(painted, 0.6)),
        ]),
        shine: along(
            [
                [0.296, 0.024],
                [0.312, 0.02],
                [0.32, 0.008],
            ],
            color(0xff6a2a),
        ),
    };
};
