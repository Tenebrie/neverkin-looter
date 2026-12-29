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
    sin,
    vec2,
    vec3,
} from 'three/tsl';
import { ramp } from '../colorRamp.ts';

// What the looks of the whole picture are made with, see `allPictureLooks.ts`.

export type Color = THREE.Node<'vec3'>;
export type Spot = THREE.Node<'vec2'>;
export type Value = THREE.Node<'float'>;

export interface Finished {
    /** The finished picture at a spot of the screen, from 0 to 1, in the colours that a screen shows. */
    read: (at: Spot) => Color;
    /** The screen's width divided by its height. */
    aspect: Value;
    /** Where on the ground a spot of the screen is, in metres. Patterns that go by it lie still while the camera moves. */
    toGround: (at: Spot) => Spot;
    /** The other way around. */
    toScreen: (onGround: Spot) => Spot;
    /** How far the ground has moved over the screen, as parts of its size, for patterns made of squares. */
    moved: Spot;
    /** In seconds. */
    time: Value;
}

export interface PictureLook {
    draw: (picture: Finished) => Color;
}

/** Rows of a screen that sizes of strokes, dots and lines are given in, so that they look the same on any. */
export const ROWS = 1080;

/** What is `x` to the right and `y` below, in rows. */
export const near = (at: Spot, aspect: Value, x: number, y: number): Spot =>
    at.add(vec2(float(x / ROWS).div(aspect), y / ROWS));

export const saturate = (color: Color, by: number): Color =>
    mix(vec3(luminance(color)), color, by).max(0);

/** Contrast around a middle, by an S that never leaves 0 to 1. */
export const contrast = (color: Color, by: number): Color => {
    const c = color.clamp(0, 1);
    return mix(c, c.mul(c).mul(c.mul(-2).add(3)), by);
};

/** The same number for the same pixel, from 0 to 1, without any pattern. */
export const speckle = (cell: Spot): Value =>
    fract(sin(dot(cell, vec2(12.9898, 78.233))).mul(43758.5453));

/** Where a pixel is in an ordered pattern of 4 by 4, from 0 to 1. */
export function weave(cell: Spot): Value {
    const half = (at: Spot): Value => {
        const { x, y } = floor(at).mod(2);
        return fract(x.div(2).add(y.mul(y).mul(0.75)));
    };
    return half(cell.div(2)).mul(0.25).add(half(cell));
}

/** How much the brightness changes around a spot, for outlines. */
export function findEdge({ read, aspect }: Finished, at: Spot, wide: number): Value {
    const light = (x: number, y: number) => luminance(read(near(at, aspect, x * wide, y * wide)));
    const [a, b, c, d] = [light(-1, -1), light(1, -1), light(-1, 1), light(1, 1)];
    const [across, down] = [a.sub(d), b.sub(c)];
    const mean = a.add(b).add(c).add(d).div(4);
    // By how bright it is there, or nothing in the dark would have any.
    return across.mul(across).add(down.mul(down)).sqrt().div(mean.add(0.12));
}

/** Round dots on a turned grid, from 0 in their middles to 1 between them. */
export function findDots(at: Spot, aspect: Value, size: number, turn: number): Value {
    const spot = at.mul(vec2(aspect, 1)).mul(ROWS / size);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const turned = vec2(spot.x.mul(c).sub(spot.y.mul(s)), spot.x.mul(s).add(spot.y.mul(c)));
    return length(fract(turned).sub(0.5)).div(0.7071);
}

/** How much a colour is one of its own rather than grey, from 0 to 1. */
export function getPurity(color: Color): Value {
    const most = max(color.r, max(color.g, color.b));
    return most.sub(min(color.r, min(color.g, color.b))).div(max(most, 0.001));
}

/** What shines in a strong colour, such as an element, a warning or neon, from 0 to 1. */
export function findBright(color: Color): Value {
    const most = max(color.r, max(color.g, color.b));
    return ramp(0.5, 0.8, getPurity(color)).mul(ramp(0.45, 0.8, most));
}

/** Squares over the screen that stay on the ground as well as they can, so many from top to bottom: where each is, and its middle. */
export function findCells(
    { aspect, moved }: Pick<Finished, 'aspect' | 'moved'>,
    at: Spot,
    rows: Value | number,
) {
    const grid = vec2(aspect.mul(rows), rows);
    const shift = fract(moved.mul(grid));
    const place = at.mul(grid).sub(shift);
    const cell = floor(place);
    return {
        cell: cell.sub(floor(moved.mul(grid))),
        middle: cell.add(0.5).add(shift).div(grid),
        within: fract(place),
        grid,
    };
}
