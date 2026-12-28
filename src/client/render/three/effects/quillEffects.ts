import { rgb } from '../instances.ts';
import type { Effect, FlyingEffect } from '../effects.ts';
import { getBodyLeft, getLightLeft } from '../flightEnds.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/** Where they leave its back, and how they fly: a little lower all the way. */
const HEIGHT = { start: 0.65, end: 0.35 };
const LENGTH = 0.5;
const THICK = 0.06;

/** What comes off its back as it shakes. */
function burstQuills(
    stage: Stage,
    { position, facing, arc, theme }: Parameters<Effect>[0],
    share: number,
) {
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
}

/** Spines shaken loose, each on its way, with a pale glow: a fan of them, or one behind the other. */
export const createQuills =
    (stage: Stage): FlyingEffect =>
    (view, { share, getLevel }) => {
        burstQuills(stage, view, share);
        const { radius, theme } = view;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        return ({ part, heading, ended }, { position }) => {
            const out = 0.3 + (radius - 0.3) * part;
            const height = getLevel(out, HEIGHT.start + (HEIGHT.end - HEIGHT.start) * part);
            const at = [
                position.x + Math.cos(heading) * out,
                height,
                position.y + Math.sin(heading) * out,
            ] as const;
            const thick = THICK * getBodyLeft(ended);
            if (thick > 0)
                stage.spears.add([...at, LENGTH], [heading, -0.05, thick, 1.4], hot, main);
            const light = getLightLeft(ended);
            if (light > 0) stage.glows.add([...at, 0.45], rgb(theme.main, 0.5 * light));
        };
    };
