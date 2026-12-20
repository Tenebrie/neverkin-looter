import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/** A few sparks from the hand. */
export const createThrow =
    (stage: Stage): Effect =>
    (effect) => {
        stage.burst('sparks', 14, effect, {
            speed: [4, 10],
            up: [1, 4],
            color: () => rgb(effect.palette.main, between(1.5, 4)),
            life: [0.15, 0.4],
            size: [0.03, 0.06],
            spread: 0.9,
            height: 1.1,
            drag: 4,
            stretch: 0.03,
        });
        return undefined;
    };
