import { SHATTER_REACH } from '../../renderer.ts';
import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut } from '../stage.ts';

/** A resistance that held everything breaks: it flashes, and flies apart like glass. */
export const createShatter =
    (stage: Stage): Effect =>
    (effect, { seed, share }) => {
        const { theme, radius, position, height = 1.8 } = effect;
        const chest = height * 0.55;
        stage.burst('shards', Math.ceil(26 * share), effect, {
            speed: [3, 10],
            up: [1, 6],
            color: () => rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.2, 2.6)),
            life: [0.45, 0.9],
            size: [0.06, 0.16],
            from: radius,
            height: chest,
            drag: 2.2,
            gravity: 14,
        });
        stage.burst('sparks', Math.ceil(18 * share), effect, {
            speed: [1, 5],
            up: [0.5, 3],
            color: () => rgb(theme.hot, between(2, 4)),
            life: [0.25, 0.6],
            size: [0.03, 0.07],
            from: radius,
            height: chest,
            drag: 3,
            swirl: 0.5,
        });
        stage.flash(effect, 30 * share, 0.25, 7);
        const [hot, main] = [rgb(theme.hot, 1.4), rgb(theme.main)];
        return ({ progress }) =>
            stage.rings.add(
                [position.x, position.y, radius * SHATTER_REACH, 0],
                [easeOut(progress), seed, 0.8 * share, 0],
                hot,
                main,
            );
    };
