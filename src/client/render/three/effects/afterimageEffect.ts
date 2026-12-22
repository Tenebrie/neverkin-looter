import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

const DUST = 0x9a8fb0;

/** Dust and sparks where someone fast pushed off. Their ghosts are in `bodyGhosts.ts`. */
export const createAfterimage =
    (stage: Stage): Effect =>
    (effect) => {
        const { theme } = effect;
        const behind = { position: effect.position, facing: effect.facing + Math.PI };
        stage.burst('smoke', 8, behind, {
            speed: [1, 4.5],
            up: [0.2, 1],
            color: () => rgb(DUST, between(0.2, 0.4)),
            life: [0.3, 0.6],
            size: [0.25, 0.5],
            spread: 1.6,
            height: 0.15,
            drag: 4,
        });
        stage.burst('sparks', 14, behind, {
            speed: [2, 7],
            up: [0.5, 3],
            color: () => rgb(theme.main, between(1.2, 3)),
            life: [0.15, 0.4],
            size: [0.025, 0.05],
            spread: 1.2,
            drag: 4,
            gravity: 8,
            stretch: 0.04,
        });
    };
