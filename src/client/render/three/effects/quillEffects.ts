import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import { EFFECT_SECONDS, QUILL_SPINES } from '../../renderer.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/** Where they leave its back, and how they fly: a little lower all the way. */
const HEIGHT = { start: 0.65, end: 0.35 };
const LENGTH = 0.5;
const THICK = 0.06;

/** The seconds that a spine flies, and those between two of `quillShot`. */
const FLIGHT = EFFECT_SECONDS.quills;
const APART = EFFECT_SECONDS.quillShot - FLIGHT;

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

/** A spine on its way at this angle, `flown` of its range, from 0 to 1, with a pale glow. Gone once it is at a wall. */
function drawSpine(
    stage: Stage,
    { position, radius, theme }: Parameters<Effect>[0],
    angle: number,
    flown: number,
    stop = Infinity,
) {
    const out = 0.3 + (radius - 0.3) * flown;
    if (out > stop) return;
    const height = HEIGHT.start + (HEIGHT.end - HEIGHT.start) * flown;
    const fading = Math.max(0, (flown - 0.85) / 0.15);
    const [x, z] = [position.x + Math.cos(angle) * out, position.y + Math.sin(angle) * out];
    stage.spears.add(
        [x, height, z, LENGTH],
        [angle, -0.05, THICK, 1.4],
        rgb(theme.hot),
        rgb(theme.main),
    );
    stage.glows.add([x, height, z, 0.45], rgb(theme.main, 0.5 * (1 - fading)));
}

/** A fan of spines shaken loose, flying out over the slice of its area. */
export const createQuills =
    (stage: Stage): Effect =>
    (view, { share }) => {
        burstQuills(stage, view, share);
        const angles = Array.from(
            { length: QUILL_SPINES },
            (_, index) => view.facing + view.arc * (index / (QUILL_SPINES - 1) - 0.5),
        );
        return ({ progress }) => {
            for (const [index, angle] of angles.entries())
                drawSpine(stage, view, angle, progress, view.stops?.[index]);
        };
    };

/** Two spines, one behind the other. */
export const createQuillShot =
    (stage: Stage): Effect =>
    (view, { share }) => {
        burstQuills(stage, view, share);
        return ({ progress }) => {
            const seconds = progress * (FLIGHT + APART);
            for (const since of [seconds, seconds - APART])
                if (since >= 0 && since <= FLIGHT)
                    drawSpine(stage, view, view.facing, since / FLIGHT, view.stops?.[0]);
        };
    };
