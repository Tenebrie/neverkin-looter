import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST } from '../stage.ts';

/** A shot that bursts: a flash, and splinters out to a ring at the end of its reach. It doesn't shake anything. */
export const createPop =
    (stage: Stage): Effect =>
    (effect, { seed, share }) => {
        const { theme, radius, position } = effect;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const { x, y } = position;
        stage.flash(effect, 34 * share, 0.16, 4 + radius * 2);
        stage.burst('sparks', Math.ceil(22 * share), effect, {
            speed: [radius * 4, radius * 9],
            up: [0.5, 5],
            color: () => rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(1.8, 4)),
            life: [0.15, 0.4],
            size: [0.03, 0.07],
            height: CHEST,
            drag: 5,
            gravity: 10,
            stretch: 0.04,
        });
        stage.burst('shards', Math.ceil(8 * share), effect, {
            speed: [radius * 2, radius * 5],
            up: [1.5, 5],
            color: () => rgb(theme.main, between(0.5, 1.2)),
            life: [0.3, 0.6],
            size: [0.05, 0.12],
            height: CHEST,
            drag: 2.5,
            gravity: 14,
        });
        return ({ progress }) => {
            const left = (1 - progress) ** 2;
            // The band of a ring ends at 0.95 of its radius.
            stage.rings.add([x, y, radius * 1.05, 0], [progress, seed, 2 * share, 0], hot, main);
            const size = radius * (0.7 + 0.5 * progress);
            stage.glows.add([x, CHEST, y, size], rgb(theme.hot, 1.6 * left ** 2 * share));
        };
    };
