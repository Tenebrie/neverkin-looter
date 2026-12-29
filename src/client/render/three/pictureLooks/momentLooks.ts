import {
    floor,
    fract,
    length,
    luminance,
    max,
    min,
    mix,
    screenUV,
    sin,
    vec2,
    vec3,
} from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import { tint } from '../instances.ts';
import type { Color, PictureLook, Spot, Value } from './lookTools.ts';
import { contrast, findBright, getPurity, near, ROWS, saturate, speckle } from './lookTools.ts';

/** Burnt, oversharp and far too much, as in a game about rhythm and bullets. */
export const fried: PictureLook = {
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

/** Black and white, in which only the elements, warnings and neon keep their colour. */
export const noir: PictureLook = {
    draw({ read, aspect }) {
        const color = read(screenUV);
        const light = contrast(vec3(luminance(color).mul(1.02).clamp(0, 1)), 1);
        const away = length(screenUV.sub(0.5).mul(vec2(aspect.mul(0.62), 1)));
        const corners = ramp(0.95, 0.25, away).mul(0.65).add(0.35);
        const grain = speckle(floor(screenUV.mul(vec2(aspect.mul(ROWS), ROWS)))).sub(0.5);
        const grey = light
            .mul(vec3(0.97, 0.99, 1.04))
            .mul(corners)
            .add(grain.mul(0.045));
        return mix(grey, saturate(color, 1.35).mul(1.1), findBright(color).mul(getPurity(color)));
    },
};

/** Light that a moving surface gathers in lines on the ground. Slow, and only bright and dark, as nothing may sway. */
function findCaustics(at: Spot, time: Value): Value {
    const layer = (scale: number, pace: number, turn: number): Value => {
        const [c, s] = [Math.cos(turn) * scale, Math.sin(turn) * scale];
        const { x, y } = vec2(at.x.mul(c).sub(at.y.mul(s)), at.x.mul(s).add(at.y.mul(c)));
        const t = time.mul(pace);
        const bent = sin(x.add(sin(y.mul(1.3).add(t)))).add(
            sin(y.add(sin(x.mul(1.1).sub(t.mul(0.8))))),
        );
        return ramp(0.5, 0, bent.abs());
    };
    return layer(1.5, 0.35, 0.4)
        .mul(layer(1.1, 0.27, 1.9))
        .add(layer(2.3, 0.3, 2.7).mul(0.3));
}

/** How far below the surface it seems, each from 0 to 1. */
interface Depth {
    /** How much of the red is gone. */
    red: number;
    /** How much of what is far from the middle the water takes. */
    murk: number;
    /** How much of the light the waves above gather in lines. */
    caustics: number;
    /** How much what shines in a strong colour of its own keeps it. */
    keeps: number;
    /** How much red stays, as warnings are, also where it only lies thinly on the ground. */
    warnings: number;
}

/**
 * Where it is red, from 0 to 1. In warnings on the ground the other colours are at most half as strong, and on floors in orange or
 * pink light at least two thirds, which must not count, or the light would get an edge.
 */
const findRed = (color: Color): Value =>
    ramp(0.65, 0.5, max(color.g, color.b).div(max(color.r, 0.001))).mul(ramp(0.3, 0.5, color.r));

/** At the bottom of the sea, with the sun far above. */
const createDeep = ({ red, murk, caustics, keeps, warnings }: Depth): PictureLook => ({
    draw({ read, toGround, time, aspect }) {
        const color = read(screenUV);
        const light = luminance(color);
        const away = length(screenUV.sub(vec2(0.5, 0.52)).mul(vec2(aspect.mul(0.6), 1)));
        // Red is gone first, and with distance everything else.
        const far = ramp(0.12, 0.72, away);
        const drowned = color
            .mul(vec3(1 - red, 0.95, 1.02))
            .add(vec3(0, light.mul(0.12), light.mul(0.16)));
        const lines = findCaustics(toGround(screenUV), time).mul(light.mul(0.9).add(0.05));
        const sun = lines.mul(caustics);
        const lit = drowned.mul(1.15).add(vec3(0.45, 0.85, 0.8).mul(sun).mul(0.55));
        const water = mix(tint(0x0a4a58), tint(0x052330), ramp(0.3, 0.9, away));
        const all = mix(lit, water.add(lit.mul(0.25)), far.mul(murk));
        const kept = max(findBright(color).mul(keeps), findRed(color).mul(warnings));
        return mix(all, color, kept);
    },
});

export const deep = createDeep({ red: 0.5, murk: 0.75, caustics: 1, keeps: 0.55, warnings: 0 });
/** The same for playing in it: enemies at the edge of the screen, warnings and loot show as well as without it. */
export const underwater = createDeep({
    ...{ red: 0.32, murk: 0.4, caustics: 0.55 },
    ...{ keeps: 0.9, warnings: 0.95 },
});

/** A thermal camera: what burns or glows is hot, and the sea is cold. */
export const heat: PictureLook = {
    draw({ read, aspect }) {
        const get = (x: number, y: number) => read(near(screenUV, aspect, x, y));
        // Such cameras are never quite sharp.
        const color = get(-1.5, 0).add(get(1.5, 0)).add(get(0, -1.5)).add(get(0, 1.5)).div(4);
        const warmth = color.r.sub(color.b).mul(0.55);
        const value = luminance(color)
            .sqrt()
            .mul(0.75)
            .add(warmth)
            .add(findBright(color).mul(0.35));
        const hot = value.clamp(0, 1);
        const cold = mix(tint(0x05020f), tint(0x3a0d7a), ramp(0.05, 0.32, hot));
        const warm = mix(cold, tint(0xc81e5a), ramp(0.3, 0.5, hot));
        const burning = mix(warm, tint(0xff8a14), ramp(0.48, 0.7, hot));
        const white = mix(burning, tint(0xfff6c8), ramp(0.72, 0.98, hot));
        const line = fract(screenUV.y.mul(ROWS / 4))
            .sub(0.5)
            .abs()
            .mul(0.12);
        return white.mul(line.oneMinus());
    },
};
