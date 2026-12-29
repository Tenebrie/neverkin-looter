// How each of the shared surfaces looks, from numbers alone, see `src/client/render/three/surfaces.ts`. Whoever plays sees
// a pixel of the screen for about three of these, so what is narrower than 1 cm is gone from the game's camera, and
// what is small and strong would flicker there. Large and soft, or few and clear.
import { createHills } from '../src/client/render/three/floorNoise.ts';
import type { SurfaceName } from '../src/client/render/three/surfaces.ts';
import { MOST_TINT, SURFACE_METRES } from '../src/client/render/three/surfaces.ts';

type Rgb = readonly [number, number, number];

/** One point of a surface. */
interface Spot {
    /** What the colour of a part is multiplied with. On average it comes to about 1, so a kit's colours stay what they are. */
    tint: Rgb;
    /** In millimetres. Only slopes are seen, and they are gentle, as everything around is flat. */
    height: number;
    /** From 0 for a mirror to 1 for chalk. */
    roughness: number;
}

/** `u` goes along the grain, `v` across it, both from 0 to 1 over the whole picture, where it meets itself. */
type Surface = (u: number, v: number) => Spot;

/** The same numbers every time, from 0 to 1. */
function createRandom(seed: number): () => number {
    let state = seed;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) | 0;
        return (state >>> 0) / 2 ** 32;
    };
}

/** Goes smoothly from 0 to 1 as `value` goes from `from` to `to`, whichever is larger. */
const ramp = (from: number, to: number, value: number): number => {
    const part = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return part * part * (3 - 2 * part);
};
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
const mixRgb = (from: Rgb, to: Rgb, share: number): Rgb => [
    mix(from[0], to[0], share),
    mix(from[1], to[1], share),
    mix(from[2], to[2], share),
];
const shadeRgb = ([r, g, b]: Rgb, by: number): Rgb => [r * by, g * by, b * by];
/** How far it is from one point to another in a picture that goes on where it ends, from -0.5 to 0.5. */
const wrap = (away: number): number => away - Math.round(away);

/** Lines of grain across a picture. A plank of 30 cm has about five. */
const LINES = 34;

/** Old planks: broad lines of grain that bend around a few knots, some split, some gone grey in the sun. */
function createWood(): Surface {
    const random = createRandom(11);
    const [bends, drifts, greys] = [
        createHills(2, random, 5),
        createHills(5, random, 14),
        createHills(2, random, 7),
    ];
    const lines = Array.from({ length: LINES }, () => ({ tone: random(), dark: random() }));
    const knots = Array.from({ length: 7 }, (_, i) => ({
        ...{ u: random(), v: (i + random() * 0.8) / 7 },
        size: 0.7 + random() * 0.6,
    }));
    const splits = Array.from({ length: 10 }, (_, i) => ({
        ...{ u: random(), v: (i + random()) / 10 },
        ...{ half: 0.05 + random() * 0.1, bend: random() * 6 },
    }));
    return (u, v) => {
        let across = v * LINES + bends(u, v) * 2.6 + drifts(u, v) * 0.9;
        let core = 0;
        for (const knot of knots) {
            const along = wrap(u - knot.u) / (0.05 * knot.size);
            const beside = wrap(v - knot.v) / (0.014 * knot.size);
            const near = Math.exp(-(along * along + beside * beside) / 2);
            // Lines close to it are pushed apart, and those further away hardly.
            across -= beside * near * 0.55;
            core = Math.max(core, ramp(1.15, 0.55, Math.hypot(along * 1.7, beside)));
        }
        const line = Math.floor(across);
        const part = across - line;
        const here = lines[((line % LINES) + LINES) % LINES];
        const next = lines[(((line + 1) % LINES) + LINES) % LINES];
        const tone = mix(here?.tone ?? 0, next?.tone ?? 0, ramp(0.6, 1, part));
        const groove = (next?.dark ?? 0) > 0.62 ? ramp(0.45, 0.92, part) * ramp(1, 0.94, part) : 0;
        let split = 0;
        for (const { u: at, v: beside, half, bend } of splits) {
            const along = wrap(u - at) / half;
            if (Math.abs(along) >= 1) continue;
            const path = beside + 0.002 * Math.sin(along * 3 + bend);
            const wide = 0.0032 * (1 - along * along);
            split = Math.max(split, ramp(wide, wide * 0.35, Math.abs(wrap(v - path))));
        }
        const grey = ramp(-0.12, 0.3, greys(u, v) + (tone - 0.5) * 0.16);
        const shade =
            (1 + (tone - 0.5) * 0.26 + drifts(u, v) * 0.14) *
            (1 - groove * 0.24) *
            (1 - core * 0.38) *
            (1 - split * 0.45);
        return {
            tint: shadeRgb(mixRgb([1.06, 1, 0.92], [0.94, 0.99, 1.04], grey), shade),
            height: tone * 1.6 - groove * 2.4 - split * 5 + core * 1.5,
            // What stands out is rubbed smooth by feet.
            roughness: 0.86 - tone * 0.14 + groove * 0.08 + split * 0.1,
        };
    };
}

/** Metal that was painted or plain once: a few dents, large patches of rust with an edge, and some long scratches. */
function createMetal(): Surface {
    const random = createRandom(23);
    const [dents, patches, edges, crumbs] = [
        createHills(5, random),
        createHills(4, random),
        createHills(11, random),
        createHills(26, random),
    ];
    const scratches = Array.from({ length: 14 }, () => ({
        ...{ u: random(), v: random() },
        ...{ half: 0.03 + random() * 0.09, lean: (random() - 0.5) * 0.7 },
    }));
    return (u, v) => {
        const spread = patches(u, v) + edges(u, v) * 0.42 + crumbs(u, v) * 0.16;
        // A pale, warm rim that creeps ahead, and the rust itself.
        const [rim, rust] = [ramp(0.1, 0.18, spread), ramp(0.19, 0.24, spread)];
        let scratch = 0;
        for (const one of scratches) {
            const along = wrap(u - one.u) / one.half;
            if (Math.abs(along) >= 1) continue;
            const wide = 0.0022 * (1 - along * along);
            const away = Math.abs(wrap(v - one.v - along * one.half * one.lean));
            scratch = Math.max(scratch, ramp(wide, wide * 0.3, away));
        }
        scratch *= 1 - rust;
        const shade = 1.06 + dents(u, v) * 0.16 + edges(u, v) * 0.1;
        const steel = shadeRgb(mixRgb([1, 1, 1], [1.02, 0.86, 0.72], rim), shade + scratch * 0.18);
        const rusty = shadeRgb([0.92, 0.6, 0.42], shade + crumbs(u, v) * 0.22);
        return {
            tint: mixRgb(steel, rusty, rust),
            height: dents(u, v) * 9 + rust * (1.2 + crumbs(u, v) * 2.4) - scratch * 0.8,
            roughness: mix(0.42 + rim * 0.2 - scratch * 0.08, 0.95, rust),
        };
    };
}

/** Sailcloth: bleached in places, creased where it was folded, with the marks that old rain left. */
function createCanvas(): Surface {
    const random = createRandom(37);
    const [bleached, creases, hangs, threads, stains, ragged] = [
        createHills(2, random),
        createHills(6, random, 3),
        createHills(3, random, 9),
        createHills(48, random, 12),
        createHills(3, random),
        createHills(9, random),
    ];
    return (u, v) => {
        const wet = stains(u, v) + ragged(u, v) * 0.22;
        // Water leaves what it carried at its edge, as a line.
        const mark = ramp(0.12, 0.17, wet) * ramp(0.21, 0.17, wet);
        const inside = ramp(0.14, 0.24, wet);
        const fold = 1 - ramp(0, 0.16, Math.abs(creases(u, v)));
        const thread = threads(u, v);
        const shade =
            (1.03 + bleached(u, v) * 0.2 + thread * 0.05) *
            (1 - mark * 0.13) *
            (1 - inside * 0.07) *
            (1 - fold * 0.04);
        return {
            tint: shadeRgb(
                mixRgb([1, 1, 1], [1.03, 0.96, 0.85], Math.max(mark, inside * 0.7)),
                shade,
            ),
            height: hangs(u, v) * 16 + creases(u, v) * 9 + thread * 0.5,
            roughness: 0.95 - bleached(u, v) * 0.05,
        };
    };
}

const createSurface: Record<SurfaceName, () => Surface> = {
    wood: createWood,
    metal: createMetal,
    canvas: createCanvas,
};

/** How strongly the relief leans, as what is a few millimetres high is hardly seen otherwise. */
const RELIEF = 1.6;

const toByte = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);

/** Both pictures of a surface, `size` pixels in each direction with three bytes each, see `getSurfaceFiles`. */
export function paintSurface(
    name: SurfaceName,
    size: number,
): { color: Uint8Array; relief: Uint8Array } {
    const getSpot = createSurface[name]();
    const spots = Array.from({ length: size * size }, (_, i) =>
        getSpot(((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size),
    );
    // Their brightness alone, as steel would look blue if the red of its rust was taken off everywhere.
    const average =
        spots.reduce((sum, { tint: [r, g, b] }) => sum + (r + g + b) / 3, 0) / spots.length;
    const getHeight = (column: number, row: number) =>
        spots[((row + size) % size) * size + ((column + size) % size)]?.height ?? 0;
    /** From one pixel to the second next, in millimetres. */
    const apart = (SURFACE_METRES * 2000) / size;
    const [color, relief] = [new Uint8Array(size * size * 3), new Uint8Array(size * size * 3)];
    for (const [i, { tint, roughness }] of spots.entries()) {
        const [column, row] = [i % size, Math.floor(i / size)];
        const slope = [
            getHeight(column - 1, row) - getHeight(column + 1, row),
            getHeight(column, row - 1) - getHeight(column, row + 1),
        ].map((rise) => (rise / apart) * RELIEF);
        const long = Math.hypot(...slope, 1);
        for (const channel of [0, 1, 2])
            color[i * 3 + channel] = toByte((tint[channel] ?? 0) / average / MOST_TINT);
        relief[i * 3] = toByte((slope[0] ?? 0) / long / 2 + 0.5);
        relief[i * 3 + 1] = toByte((slope[1] ?? 0) / long / 2 + 0.5);
        relief[i * 3 + 2] = toByte(roughness);
    }
    return { color, relief };
}
