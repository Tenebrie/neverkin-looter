import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { easeOut } from '../stage.ts';
import { createBlades } from '../blades.ts';

const COUNT = 7;

/** A fan of cards that opens along a wide sweep, the other way every time. */
export function createFlourish(stage: Stage): Effect {
    const blades = stage.layer(createBlades(stage.scene));
    let nextTurn = 1;

    return (effect, { seed }) => {
        const { position, facing, arc, radius, palette } = effect;
        const { x, y } = position;
        const turn = nextTurn;
        nextTurn = -turn;
        stage.flash(effect, 22, 0.25, 8);

        const [hot, main] = [rgb(palette.hot, 1.2), rgb(palette.main)];
        return ({ progress }) => {
            blades.add(
                [x, 1.2, y, facing],
                [radius, arc * 1.1, 0.35, 1],
                [progress, seed, 1.5, turn],
                hot,
                main,
            );
            const opened = easeOut(Math.min(1, progress * 1.8));
            const closing = Math.max(0, progress * 2.2 - 1.2);
            for (let i = 0; i < COUNT; i++) {
                // They start together at one side, and spread out behind the first.
                const part = (opened * (i + 0.5)) / COUNT;
                const angle = facing + (part - 0.5) * arc * turn;
                const out = radius * (0.45 + 0.35 * opened) * (1 - closing * 0.4);
                stage.cards.add(
                    [
                        x + Math.cos(angle) * out,
                        1.15 + Math.sin(part * Math.PI) * 0.35,
                        y + Math.sin(angle) * out,
                        0.75 * (1 - closing),
                    ],
                    [-0.9, -angle - Math.PI / 2, 0, 1.3],
                    hot,
                    main,
                );
            }
        };
    };
}
