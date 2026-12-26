import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut } from '../stage.ts';

const LEAF = 0x7ed957;

/** A golden circle that soaks into the ground, and leaves that rise all over it. */
export const createBloom =
    (stage: Stage): Effect =>
    (effect, { seed }) => {
        const { position, radius, theme } = effect;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        stage.flash(effect, 35 * radius, 0.6, 6 + radius * 2);
        stage.burst('sparks', Math.ceil(radius * 18), effect, {
            speed: [0.2, 1.2],
            up: [1.2, 4],
            color: () => rgb(Math.random() < 0.5 ? theme.main : LEAF, between(1.2, 3)),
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
            stage.glows.add([x, 0.4, y, size * 1.2], rgb(theme.main, 0.7 * left ** 2));
        };
    };

/**
 * A soft glow that opens around someone and rises off them, or what their healing's look does to whoever it lands on. It
 * happens often, so it neither flashes nor shakes.
 */
export const createMend =
    (stage: Stage, looks: Looks): Effect =>
    (effect, { seed, share }) => {
        const { theme } = effect;
        if (effect.look)
            return getLook(looks, effect.look).hit(effect, { share, seed, isBlow: false });
        stage.burst('sparks', 9, effect, {
            speed: [0.1, 0.5],
            up: [0.9, 2.2],
            color: () => rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(0.9, 1.9)),
            life: [0.5, 0.9],
            size: [0.05, 0.09],
            from: effect.radius,
            height: 0.4,
            drag: 1.5,
            swirl: 0.6,
        });
        return ({ position: { x, y }, radius, progress }) => {
            const left = (1 - progress) ** 2 * share;
            const size = radius * (0.8 + 0.7 * easeOut(progress));
            stage.glows.add([x, 0.9, y, size * 2.2], rgb(theme.main, 0.55 * left));
            stage.rings.add(
                [x, y, size, 0],
                [progress, 0, 0.9 * left, 0],
                rgb(theme.hot),
                rgb(theme.main),
            );
        };
    };
