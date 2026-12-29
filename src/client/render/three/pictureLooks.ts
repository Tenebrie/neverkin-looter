import type * as THREE from 'three/webgpu';
import {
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
import type { LookName } from '../../pictureLook.ts';
import { ramp } from './colorRamp.ts';
import { tint } from './instances.ts';

// Looks that the whole picture can have, drawn over it once it is finished. The interface isn't part of the picture, so
// it stays as sharp as it is.

type Color = THREE.Node<'vec3'>;
type Spot = THREE.Node<'vec2'>;
type Value = THREE.Node<'float'>;

interface Finished {
    /** The finished picture at a spot of the screen, from 0 to 1, in the colours that a screen shows. */
    read: (at: Spot) => Color;
    /** The screen's width divided by its height. */
    aspect: Value;
}

export interface PictureLook {
    draw: (picture: Finished) => Color;
}

/** Rows of a screen that sizes of strokes, dots and lines are given in, so that they look the same on any. */
const ROWS = 1080;

/** What is `x` to the right and `y` below, in rows. */
const near = (at: Spot, aspect: Value, x: number, y: number): Spot =>
    at.add(vec2(float(x / ROWS).div(aspect), y / ROWS));

const saturate = (color: Color, by: number): Color => mix(vec3(luminance(color)), color, by).max(0);

/** Contrast around a middle, by an S that never leaves 0 to 1. */
const contrast = (color: Color, by: number): Color => {
    const c = color.clamp(0, 1);
    return mix(c, c.mul(c).mul(c.mul(-2).add(3)), by);
};

/** The same number for the same pixel, from 0 to 1, without any pattern. */
const speckle = (cell: Spot): Value => fract(sin(dot(cell, vec2(12.9898, 78.233))).mul(43758.5453));

/** Where a pixel is in an ordered pattern of 4 by 4, from 0 to 1. */
function weave(cell: Spot): Value {
    const half = (at: Spot): Value => {
        const { x, y } = floor(at).mod(2);
        return fract(x.div(2).add(y.mul(y).mul(0.75)));
    };
    return half(cell.div(2)).mul(0.25).add(half(cell));
}

/** How much the brightness changes around a spot, for outlines. */
function findEdge({ read, aspect }: Finished, at: Spot, wide: number): Value {
    const light = (x: number, y: number) => luminance(read(near(at, aspect, x * wide, y * wide)));
    const [a, b, c, d] = [light(-1, -1), light(1, -1), light(-1, 1), light(1, 1)];
    const [across, down] = [a.sub(d), b.sub(c)];
    const mean = a.add(b).add(c).add(d).div(4);
    // By how bright it is there, or nothing in the dark would have any.
    return across.mul(across).add(down.mul(down)).sqrt().div(mean.add(0.12));
}

/** Round dots on a turned grid, from 0 in their middles to 1 between them. */
function findDots(at: Spot, aspect: Value, size: number, turn: number): Value {
    const spot = at.mul(vec2(aspect, 1)).mul(ROWS / size);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const turned = vec2(spot.x.mul(c).sub(spot.y.mul(s)), spot.x.mul(s).add(spot.y.mul(c)));
    return length(fract(turned).sub(0.5)).div(0.7071);
}

/** Rows of pixels in the look of old games. */
const PIXEL_ROWS = 270;
const PIXEL_SHADES = 10;

const pixel: PictureLook = {
    draw({ read, aspect }) {
        const grid = vec2(aspect.mul(PIXEL_ROWS), PIXEL_ROWS);
        const cell = floor(screenUV.mul(grid));
        const at = cell.add(0.5).div(grid);
        const quarter = vec2(0.25).div(grid);
        const [right, up] = [quarter.mul(vec2(1, 1)), quarter.mul(vec2(1, -1))];
        const mean = read(at.add(right))
            .add(read(at.sub(right)))
            .add(read(at.add(up)))
            .add(read(at.sub(up)))
            .div(4);
        const rich = contrast(saturate(mean, 1.4).mul(1.15), 0.5);
        // Its strongest part goes in steps, and the rest along with it, so that shades keep their hue.
        const most = max(rich.r, max(rich.g, rich.b)).max(0.0001);
        const stepped = floor(most.sqrt().mul(PIXEL_SHADES).add(weave(cell).mul(0.3).add(0.35)));
        const shade = stepped.div(PIXEL_SHADES);
        return rich.div(most).mul(shade.mul(shade));
    },
};

const fried: PictureLook = {
    draw({ read, aspect }) {
        const middle = screenUV.sub(0.5);
        const apart = middle.mul(0.0045);
        const get = (x: number, y: number) => read(near(screenUV, aspect, x, y));
        const here = vec3(read(screenUV.add(apart)).r, get(0, 0).g, read(screenUV.sub(apart)).b);
        const around = get(-3, 0).add(get(3, 0)).add(get(0, -3)).add(get(0, 3)).div(4);
        const sharp = here.add(here.sub(around).mul(1.6)).max(0);
        const hot = contrast(saturate(sharp, 1.7).mul(1.5), 1);
        const light = luminance(hot);
        const burnt = mix(
            mix(tint(0x0a0010), tint(0xd0082a), ramp(0.02, 0.4, light)),
            mix(tint(0xff7a10), tint(0xfff2b0), ramp(0.6, 1, light)),
            ramp(0.3, 0.75, light),
        );
        // What has a strong colour of its own, such as an element, keeps it.
        const most = max(hot.r, max(hot.g, hot.b));
        const pure = most.sub(min(hot.r, min(hot.g, hot.b))).div(max(most, 0.001));
        const own = ramp(0.55, 0.95, pure).mul(ramp(0.3, 0.8, most));
        const all = mix(burnt, hot, own.mul(0.75).add(0.15));
        const steps = 9;
        return floor(all.mul(steps).add(0.5)).div(steps);
    },
};

const ink: PictureLook = {
    draw(picture) {
        const { read, aspect } = picture;
        const color = contrast(saturate(read(screenUV), 1.3).mul(1.25), 0.3);
        const most = max(color.r, max(color.g, color.b)).max(0.0001);
        const level = most.mul(4);
        const base = floor(level);
        const soft = ramp(0.42, 0.58, fract(level));
        const flat = color.div(most).mul(base.add(soft).add(0.35).div(4.35));
        const dots = findDots(screenUV, aspect, 7, 0.6);
        const dark = ramp(0.42, 0.05, most);
        const dotted = flat.mul(mix(1, 0.45, ramp(dark.add(0.08), dark.sub(0.08), dots).mul(dark)));
        const line = ramp(0.42, 0.95, findEdge(picture, screenUV, 1.3));
        return mix(dotted, tint(0x05060c), line.mul(0.92));
    },
};

/** How far a stroke of the brush reaches, in rows. */
const BRUSH = 6.5;

const paint: PictureLook = {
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

const print: PictureLook = {
    draw({ read, aspect }) {
        const color = read(screenUV).mul(1.35).clamp(0, 1);
        const light = contrast(vec3(luminance(color)), 0.6).r.sqrt();
        const warmth = color.r.sub(color.b).add(color.g.sub(color.b).mul(0.3));
        const isWarm = ramp(-0.04, 0.16, warmth);
        const inks = mix(tint(0x1fa0a8), tint(0xff6a3c), isWarm);
        const dots = findDots(screenUV, aspect, 5, 0.35);
        const inked = ramp(-0.12, 0.12, light.sub(dots.mul(0.75)));
        const paper = tint(0x10131f);
        const printed = mix(paper, inks, inked.mul(light.mul(0.7).add(0.3)));
        return mix(printed, tint(0xfff0d8), ramp(0.72, 0.98, light));
    },
};

const film: PictureLook = {
    draw({ read, aspect }) {
        const color = read(screenUV);
        const light = luminance(color);
        const cold = mix(color, vec3(light).mul(vec3(0.62, 1, 1.22)), 0.42);
        const warm = saturate(color, 1.08).mul(vec3(1.1, 1, 0.86));
        const toned = contrast(mix(cold, warm, ramp(0.12, 0.6, light)).mul(1.12), 0.6);
        const away = length(screenUV.sub(0.5).mul(vec2(aspect.mul(0.62), 1)));
        const corners = ramp(0.95, 0.35, away).mul(0.6).add(0.4);
        const grain = speckle(floor(screenUV.mul(vec2(aspect.mul(ROWS), ROWS)))).sub(0.5);
        return toned.mul(corners).add(grain.mul(0.03));
    },
};

export const PICTURE_LOOKS: Readonly<Record<LookName, PictureLook>> = {
    ...{ pixel, fried, ink, paint, print, film },
};
