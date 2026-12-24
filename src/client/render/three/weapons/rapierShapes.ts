import type { WornModel } from '../../renderer.ts';
import { color, darken, LEATHER, paintPlain } from '../garments/garmentShapes.ts';
import { createLoft, mergeShapes, paintShape, placeShape } from '../loftShapes.ts';
import type { WeaponShape } from './weaponParts.ts';
import { createRod } from './weaponParts.ts';

/** A foil: hardly more than a wire, behind a round bell for the hand. */
export const createRapier = ({ color: hex, trim = 0xb0443c }: WornModel): WeaponShape => {
    const [steel, bell] = [color(hex), color(trim)];
    return {
        body: mergeShapes([
            createRod(
                [
                    [0.07, 0.013],
                    [0.5, 0.01],
                    [0.92, 0.006],
                    [0.98, 0.001],
                ],
                steel,
                4,
            ),
            createRod(
                [
                    [0.055, 0.074],
                    [0.075, 0.062],
                    [0.1, 0.03],
                    [0.104, 0.014],
                ],
                bell,
                9,
            ),
            createRod(
                [
                    [-0.1, 0.017],
                    [-0.04, 0.021],
                    [0.056, 0.016],
                ],
                LEATHER,
            ),
            createRod(
                [
                    [-0.125, 0.016],
                    [-0.115, 0.025],
                    [-0.098, 0.022],
                ],
                darken(steel, 0.7),
            ),
        ]),
    };
};

/** What was inside a walking cane: a narrow blade, a collar, and a heron's head at the other end. */
export const createSwordcane = ({ color: hex, trim = 0x1f1c24 }: WornModel): WeaponShape => {
    const [silver, wood] = [color(hex), color(trim)];
    const head = createLoft(
        [
            { at: [-0.13, 0, 0], size: [0.022, 0.022] },
            { at: [-0.165, -0.012, 0], size: [0.03, 0.024] },
            { at: [-0.18, -0.045, 0], size: [0.022, 0.018] },
            { at: [-0.176, -0.085, 0], size: [0.01, 0.009] },
        ],
        { up: [1, 0.3, 0], sides: 6, start: 0, end: 0.045 },
    );
    return {
        body: mergeShapes([
            createRod(
                [
                    [0.08, 0.019],
                    [0.6, 0.015],
                    [0.86, 0.01],
                    [0.95, 0.001],
                ],
                silver,
                4,
            ),
            placeShape(
                createRod(
                    [
                        [0.052, 0.024],
                        [0.06, 0.031],
                        [0.082, 0.031],
                        [0.09, 0.022],
                    ],
                    darken(silver, 0.85),
                    8,
                ),
                [0, 0, 0],
            ),
            createRod(
                [
                    [-0.135, 0.019],
                    [0.054, 0.024],
                ],
                wood,
                8,
            ),
            paintShape(head, paintPlain(darken(silver, 0.95))),
        ]),
    };
};
