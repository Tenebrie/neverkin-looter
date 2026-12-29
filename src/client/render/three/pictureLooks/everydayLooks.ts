import { floor, fract, length, luminance, max, mix, screenUV, vec2, vec3 } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import { tint } from '../instances.ts';
import type { Finished, PictureLook, Value } from './lookTools.ts';
import { contrast, findBright, near, ROWS, saturate, speckle } from './lookTools.ts';

// Looks that one could play with all evening: they keep every colour that means something, and nothing is hard to see.

/** Darker towards the corners, down to so much. */
const getCorners = ({ aspect }: Finished, least: number): Value => {
    const away = length(screenUV.sub(0.5).mul(vec2(aspect.mul(0.62), 1)));
    return ramp(1, 0.35, away)
        .mul(1 - least)
        .add(least);
};

/** A film at night: cold shade, warm light, dark corners and a little grain. */
export const film: PictureLook = {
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

/** Deep, rich and soft: black velvet in the shade, and jewels where a lamp is. */
export const velvet: PictureLook = {
    draw(picture) {
        const color = picture.read(screenUV);
        const light = luminance(color);
        const rich = saturate(color, 1.22).mul(1.12);
        const shade = mix(vec3(light), color, 0.7).mul(vec3(0.86, 0.72, 1.06));
        const toned = contrast(mix(shade, rich, ramp(0.05, 0.38, light)), 0.75);
        return mix(toned, rich, findBright(color).mul(0.6)).mul(getCorners(picture, 0.62));
    },
};

/** Silver moonlight, in which lamps are gold. */
export const moonlit: PictureLook = {
    draw(picture) {
        const color = picture.read(screenUV);
        const light = luminance(color);
        const silver = vec3(light)
            .mul(vec3(0.72, 0.92, 1.22))
            .mul(1.1);
        const warmth = ramp(0.02, 0.2, color.r.sub(color.b));
        const cold = mix(silver, color, 0.42);
        const gold = saturate(color, 1.15).mul(vec3(1.12, 1, 0.84));
        const toned = contrast(mix(cold, gold, warmth), 0.55);
        return mix(toned, color, findBright(color)).mul(getCorners(picture, 0.7));
    },
};

/** Paint that dried in soft steps on rough paper, which lies still while the world moves over it. */
export const gouache: PictureLook = {
    draw(picture) {
        const { read, aspect } = picture;
        const get = (x: number, y: number) => read(near(screenUV, aspect, x, y));
        const color = contrast(saturate(get(0, 0), 1.12).mul(1.12), 0.35);
        const most = max(color.r, max(color.g, color.b)).max(0.0001);
        const level = most.sqrt().mul(7);
        const soft = floor(level)
            .add(ramp(0.25, 0.75, fract(level)))
            .div(7);
        const stepped = color.div(most).mul(soft.mul(soft));
        const grid = screenUV.mul(vec2(aspect, 1)).mul(ROWS);
        const paper = speckle(floor(grid.div(2)))
            .mul(0.5)
            .add(speckle(floor(grid.div(5))).mul(0.5));
        const rough = paper.sub(0.5).mul(0.09).add(1);
        const mixed = mix(stepped, color, findBright(color).mul(0.7).add(0.15));
        return mixed.mul(rough).mul(getCorners(picture, 0.8)).add(tint(0x1c1a22).mul(0.12));
    },
};
