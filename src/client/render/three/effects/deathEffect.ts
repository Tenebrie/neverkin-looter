import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/** Shatters into pieces, and something lighter drifts up. */
export const createDeath =
    (stage: Stage): Effect =>
    (effect, { seed, share, scale }) => {
        const { palette, radius, position } = effect;
        stage.burst('shards', Math.ceil(16 * share), effect, {
            speed: [2, 9],
            up: [2, 9],
            color: () => rgb(palette.main, between(0.6, 1.6)),
            life: [0.7, 1.5],
            size: [0.08, 0.2],
            from: radius,
            spread: 2.4,
            height: 0.7,
            drag: 0.8,
            gravity: 24,
        });
        stage.burst('sparks', Math.ceil(26 * share), effect, {
            speed: [0.2, 2],
            up: [0.8, 4.5],
            color: () => rgb(palette.main, between(1.2, 3.5)),
            life: [0.5, 1.4],
            size: [0.03, 0.08],
            from: radius,
            height: 0.6,
            drag: 1.5,
            gravity: -1,
            swirl: 0.8,
        });
        stage.flash(effect, 16 * share, 0.3, 6);

        const color = rgb(palette.main, 1.2);
        return ({ progress }) =>
            stage.rings.add(
                [position.x, position.y, radius * 4.5 * scale, 0],
                [progress, seed, 1.2 * share, 0],
                color,
                color,
            );
    };
