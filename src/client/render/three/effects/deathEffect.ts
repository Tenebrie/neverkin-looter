import type { Four } from '../instances.ts';
import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/** Bursts into a cloud of tiny lights that slow down, drift up and burn out. */
export const createDeath =
    (stage: Stage): Effect =>
    (effect, { seed, share, scale }) => {
        const { theme, radius, position } = effect;
        const light = (low: number, high: number) => () =>
            rgb(Math.random() < 0.25 ? theme.hot : theme.main, between(low, high));
        // What flies far is gone the soonest.
        stage.burst('sparks', Math.ceil(46 * share), effect, {
            ...{ speed: [2, 11], up: [1, 7], life: [0.25, 0.75], size: [0.025, 0.06] },
            color: light(1.5, 4),
            ...{ from: radius, height: 0.7, drag: 4, gravity: 3, stretch: 0.03, swirl: 0.6 },
        });
        stage.burst('sparks', Math.ceil(40 * share), effect, {
            ...{ speed: [0.2, 2.2], up: [0.6, 3.6], life: [0.6, 1.6], size: [0.02, 0.05] },
            color: light(1.2, 3.2),
            ...{ from: radius, height: 0.6, drag: 1.6, gravity: -0.9, swirl: 1.1 },
        });
        stage.burst('smoke', Math.ceil(5 * share), effect, {
            ...{ speed: [0.3, 1.4], up: [0.4, 1.3], life: [0.5, 1.1] },
            size: [0.45 * scale, 0.9 * scale],
            color: () => rgb(theme.main, between(0.08, 0.2)),
            ...{ from: radius * 0.6, height: 0.5, drag: 2.5, gravity: -0.5 },
        });
        stage.flash(effect, 16 * share, 0.3, 6);

        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        return ({ progress }) => {
            const { x, y } = position;
            const ring: Four = [progress, seed, 0.8 * share, 0];
            stage.rings.add([x, y, radius * 4.5 * scale, 0], ring, hot, main);
            const left = (1 - progress) ** 3 * share;
            stage.glows.add([x, 0.7, y, radius * 2.4 * scale], rgb(theme.main, 0.9 * left));
        };
    };
