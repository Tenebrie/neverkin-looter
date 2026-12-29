import {
    abs,
    dot,
    float,
    floor,
    fract,
    length,
    luminance,
    max,
    min,
    mix,
    screenUV,
    select,
    sin,
    vec2,
    vec3,
} from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import { tint } from '../instances.ts';
import type { Color, PictureLook, Spot, Value } from './lookTools.ts';
import { contrast, findCells, near, ROWS, saturate } from './lookTools.ts';

/** How far a stroke of the brush reaches, in rows. */
const BRUSH = 6.5;

/** Oil on canvas. */
export const paint: PictureLook = {
    draw({ read, aspect }) {
        // Of the four corners around a pixel, it takes the colour of the calmest, which leaves edges sharp.
        const corners = [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
        ] as const;
        let [best, least]: [Color, Value] = [vec3(0), float(1000)];
        for (const [x, y] of corners) {
            let [sum, squares]: [Color, Value] = [vec3(0), float(0)];
            for (const i of [0, 0.33, 0.67, 1])
                for (const j of [0, 0.33, 0.67, 1]) {
                    const one = read(near(screenUV, aspect, x * i * BRUSH, y * j * BRUSH)).toVar();
                    sum = sum.add(one);
                    squares = squares.add(dot(one, one));
                }
            const mean = sum.div(16).toVar();
            const uneven = squares.div(16).sub(dot(mean, mean)).toVar();
            const isCalmer = uneven.lessThan(least);
            best = select(isCalmer, mean, best).toVar();
            least = min(least, uneven).toVar();
        }
        const canvas = screenUV.mul(vec2(aspect, 1)).mul(ROWS / 3);
        const thread = sin(canvas.x.mul(Math.PI)).mul(sin(canvas.y.mul(Math.PI)));
        return contrast(saturate(best, 1.35).mul(1.2), 0.45).mul(thread.mul(0.06).add(1));
    },
};

/** How large a piece of glass is, in metres. */
const PIECE = 0.27;
const scatter = (cell: Spot): Spot =>
    fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))).mul(43758.5453));

/** A church window: pieces of a single colour each, held by lead, with the light behind them. */
export const glass: PictureLook = {
    draw({ read, toGround, toScreen }) {
        const place = toGround(screenUV).div(PIECE);
        const cell = floor(place);
        let [closest, second]: [Value, Value] = [float(9), float(9)];
        let middle: Spot = place;
        for (const x of [-1, 0, 1])
            for (const y of [-1, 0, 1]) {
                const one = cell.add(vec2(x, y));
                const seed = one.add(scatter(one).mul(0.8).add(0.1)).toVar();
                const away = length(seed.sub(place)).toVar();
                const isCloser = away.lessThan(closest);
                second = select(isCloser, closest, min(second, away)).toVar();
                middle = select(isCloser, seed, middle).toVar();
                closest = min(closest, away).toVar();
            }
        const one = read(toScreen(middle.mul(PIECE)));
        // What is really there still shows a little, so that people can be told from the floor.
        const seen = mix(one, read(screenUV), 0.3);
        const lit = contrast(saturate(seen, 1.75).mul(1.7), 0.35);
        const uneven = scatter(floor(middle.mul(7)))
            .x.mul(0.25)
            .add(0.88);
        // Brighter in the middle of each piece, as light comes through where it is thinnest.
        const lead = ramp(0.03, 0.13, second.sub(closest));
        return mix(tint(0x07070a), lit.mul(uneven).mul(closest.mul(-0.35).add(1.12)), lead);
    },
};

/** Stitches from top to bottom of the screen. */
const STITCHES = 190;

/** Cross-stitch: every spot is two threads over each other, on dark linen. */
export const stitched: PictureLook = {
    draw(picture) {
        const { middle, within } = findCells(picture, screenUV, STITCHES);
        const color = contrast(saturate(picture.read(middle), 1.35).mul(1.45), 0.35);
        const most = max(color.r, max(color.g, color.b)).max(0.0001);
        // As many threads as there are in a good box.
        const thread = color.div(most).mul(floor(most.mul(9).add(0.6)).div(9));
        const [rising, falling] = [abs(within.x.sub(within.y)), abs(within.x.add(within.y).sub(1))];
        const wide = 0.3;
        const [below, above] = [ramp(wide, wide * 0.55, rising), ramp(wide, wide * 0.55, falling)];
        // Twisted, so that light runs along it in short strokes.
        const twist = sin(within.x.sub(within.y).mul(18)).mul(0.1).add(1);
        const round = (away: Value) => away.div(wide).mul(-0.45).add(1.15);
        const linen = tint(0x15131a).add(luminance(color).mul(0.05));
        const first: Color = mix(linen, thread.mul(0.72).mul(round(rising)), below);
        return mix(first, thread.mul(round(falling)).mul(twist), above);
    },
};
