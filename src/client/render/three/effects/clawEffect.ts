import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { createBlades } from '../blades.ts';

/** Three parallel cuts. */
export function createClaw(stage: Stage): Effect {
    const blades = stage.layer(createBlades(stage.scene));

    return ({ position, facing, radius, arc, palette }, { seed }) => {
        const turn = Math.random() < 0.5 ? 1 : -1;
        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        return ({ progress }) =>
            blades.add(
                [position.x, 1.3, position.y, facing],
                [radius, arc, 1, 3],
                [progress, seed, 2.6, turn],
                hot,
                main,
            );
    };
}
