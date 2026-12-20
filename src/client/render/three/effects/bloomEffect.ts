import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut } from '../stage.ts';

const LEAF = 0x7ed957;

/** Something golden that soaks into the ground, and leaves that rise from it. */
export const createBloom =
    (stage: Stage): Effect =>
    (effect) => {
        const { position, radius, palette } = effect;
        stage.flash(effect, 45, 0.5, 6 + radius * 2);
        stage.burst('sparks', 34, effect, {
            speed: [0.2, 1.2],
            up: [1, 3.4],
            color: () => rgb(Math.random() < 0.5 ? palette.main : LEAF, between(0.9, 2.2)),
            life: [0.5, 1.1],
            size: [0.04, 0.09],
            from: radius,
            height: 0.15,
            drag: 1.5,
            swirl: 0.8,
        });
        return ({ progress }) => {
            const size = radius * (0.5 + 0.9 * easeOut(progress));
            const light = rgb(palette.main, 0.5 * (1 - progress) ** 2);
            stage.glows.add([position.x, 0.4, position.y, size], light);
        };
    };
