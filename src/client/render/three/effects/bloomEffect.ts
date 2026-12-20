import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut } from '../stage.ts';

const LEAF = 0x7ed957;

/** A golden circle that soaks into the ground, and leaves that rise all over it. */
export const createBloom =
    (stage: Stage): Effect =>
    (effect, { seed }) => {
        const { position, radius, palette } = effect;
        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        stage.flash(effect, 35 * radius, 0.6, 6 + radius * 2);
        stage.burst('sparks', Math.ceil(radius * 18), effect, {
            speed: [0.2, 1.2],
            up: [1.2, 4],
            color: () => rgb(Math.random() < 0.5 ? palette.main : LEAF, between(1.2, 3)),
            life: [0.6, 1.2],
            size: [0.05, 0.11],
            from: radius,
            height: 0.15,
            drag: 1.5,
            swirl: 0.8,
        });
        return ({ progress }) => {
            const { x, y } = position;
            const left = 1 - progress;
            const size = radius * (0.7 + 0.3 * easeOut(Math.min(1, progress * 4)));
            const spin = seed + stage.clock * 0.8;
            stage.sigils.add([x, y, size, spin], [progress * 8, spin, 1.5 * left, 0], hot, main);
            stage.rings.add([x, y, radius * 1.1, 0], [progress, seed, 2, 0], hot, main);
            stage.glows.add([x, 0.4, y, size * 1.2], rgb(palette.main, 0.7 * left ** 2));
        };
    };
