import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/**
 * A small puff of glowing spores that drifts up, and bits of the growth that drop limply to the
 * ground. Cheap, as swarms die by the dozen.
 */
export const createSpores =
    (stage: Stage): Effect =>
    (effect, { share }) => {
        const { theme, radius } = effect;
        const around = { ...effect, facing: 0 };
        stage.burst('sparks', Math.ceil(14 * share), around, {
            speed: [0.2, 1.4],
            up: [0.3, 1.6],
            color: () => rgb(theme.main, between(1.4, 3)),
            life: [0.6, 1.2],
            size: [0.03, 0.07],
            from: radius * 0.5,
            height: 0.45,
            drag: 2.5,
            gravity: -0.6,
            swirl: 1.2,
        });
        stage.burst('smoke', Math.ceil(4 * share), around, {
            speed: [0.3, 0.9],
            up: [0.2, 0.6],
            color: () => rgb(theme.deep, between(0.6, 1)),
            life: [0.5, 0.9],
            size: [0.25, 0.4],
            from: radius * 0.3,
            height: 0.35,
            drag: 3,
        });
        // The growth, wilting off it.
        stage.burst('shards', Math.ceil(6 * share), around, {
            speed: [0.3, 1.2],
            up: [0.5, 1.5],
            color: () => rgb(theme.deep, between(1, 1.8)),
            life: [0.5, 0.8],
            size: [0.05, 0.1],
            from: radius * 0.6,
            height: 0.5,
            drag: 1.5,
            gravity: 5,
        });
        // No light of its own: the death that comes with it has one.
        return undefined;
    };
