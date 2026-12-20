import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST } from '../stage.ts';

/** Sparks that fly on in the direction of the blow. */
export const createImpact =
    (stage: Stage): Effect =>
    (effect, { share }) => {
        const { palette } = effect;
        stage.burst('sparks', Math.ceil(13 * share), effect, {
            speed: [4, 14],
            up: [1, 6],
            color: () => rgb(Math.random() < 0.5 ? palette.hot : palette.main, between(1.8, 4.5)),
            life: [0.15, 0.45],
            size: [0.03, 0.065],
            spread: 1.5,
            height: CHEST,
            drag: 3.5,
            gravity: 14,
            stretch: 0.04,
        });
        stage.shake(effect, 0.035 * share);

        return ({ position, progress }) => {
            const glow = rgb(palette.main, share * (1 - progress) ** 2, 1.5);
            stage.glows.add([position.x, CHEST, position.y, 0.9 + progress], glow);
        };
    };
