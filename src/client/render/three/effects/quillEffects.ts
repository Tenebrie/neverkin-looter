import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/** As many as `quillVolley` shoots. */
const SPINES = 5;
/** Where they leave its back, and how they fly: a little lower all the way, slowly. */
const HEIGHT = { start: 0.65, end: 0.35 };
const LENGTH = 0.5;
const THICK = 0.06;

/** A fan of spines shaken loose, flying out slowly over the slice of its area, with a pale glow. */
export const createQuills =
    (stage: Stage): Effect =>
    ({ position, facing, radius, arc, theme }, { share }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        stage.burst(
            'shards',
            Math.ceil(8 * share),
            { position, facing },
            {
                speed: [1, 3],
                up: [1, 3],
                color: () => rgb(theme.deep, between(0.8, 1.4)),
                life: [0.3, 0.6],
                size: [0.03, 0.06],
                spread: arc * 1.6,
                height: HEIGHT.start,
                gravity: 9,
            },
        );
        const angles = Array.from(
            { length: SPINES },
            (_, index) => facing + arc * (index / (SPINES - 1) - 0.5),
        );
        return ({ progress }) => {
            const out = 0.3 + (radius - 0.3) * progress;
            const height = HEIGHT.start + (HEIGHT.end - HEIGHT.start) * progress;
            const fading = Math.max(0, (progress - 0.85) / 0.15);
            for (const angle of angles) {
                const [x, z] = [
                    position.x + Math.cos(angle) * out,
                    position.y + Math.sin(angle) * out,
                ];
                stage.spears.add([x, height, z, LENGTH], [angle, -0.05, THICK, 1.4], hot, main);
                stage.glows.add([x, height, z, 0.45], rgb(theme.main, 0.5 * (1 - fading)));
            }
        };
    };
