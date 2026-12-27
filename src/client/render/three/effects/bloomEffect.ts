import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut } from '../stage.ts';

const LEAF = 0x7ed957;

/** Light that wells up around someone and soaks back into the ground, with motes and leaves that rise from it. */
export const createBloom =
    (stage: Stage): Effect =>
    (effect, { seed }) => {
        const { position, radius, theme } = effect;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        stage.flash(effect, 35 * radius, 0.6, 6 + radius * 2);
        const rising = { from: radius * 0.9, height: 0.1, drag: 1.5, swirl: 0.8 };
        stage.burst('sparks', Math.ceil(radius * 30), effect, {
            ...{ speed: [0.1, 0.8], up: [0.8, 3.6], life: [0.6, 1.4], size: [0.025, 0.06] },
            color: () => rgb(Math.random() < 0.6 ? theme.main : theme.hot, between(1.2, 3)),
            ...rising,
        });
        stage.burst('leaves', Math.ceil(radius * 9), effect, {
            ...{ speed: [0.1, 0.8], up: [1, 3], life: [0.8, 1.4], size: [0.06, 0.12] },
            color: () => rgb(LEAF, between(0.6, 1)),
            ...rising,
        });
        return ({ progress }) => {
            const { x, y } = position;
            stage.wells.add([x, y, radius * 1.1, seed], [progress, seed, 1.7, 0], hot, main);
            stage.rings.add([x, y, radius * 1.1, 0], [progress, seed, 0.9, 0], hot, main);
            const left = Math.min(1, progress * 8) * (1 - progress) ** 2;
            stage.glows.add([x, 0.4, y, radius * 1.2], rgb(theme.main, 0.7 * left));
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
