import type * as THREE from 'three/webgpu';
import { abs, float, floor, fract, max, mix, select, sin } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import { four } from '../instances.ts';

type Value = THREE.Node<'float'>;

/** Something random between 0 and 1 for a number. Neighbours have nothing in common. */
export const random = (value: Value) => fract(sin(value.mul(127.1)).mul(4375.85));

/** Metres between two corners of a path: the large ones, and the small ones between them. */
const [LARGE, SMALL] = [0.62, 0.17];

interface BoltSpot {
    /** Along the bolt and across it, in metres. */
    place: Value;
    across: Value;
    /** In seconds, and as a part of how long it lives there, from 0 to 1. */
    age: Value;
    aged: Value;
    seed: Value;
    /** 1 where it is thicker. */
    charged: Value;
}

/**
 * Where a bolt goes, so far along it: one zigzag of large corners with small ones between them. From some of the large ones
 * another way was tried. `tried` is how far that has got to the next corner, and `isTried` whether there is one.
 */
export function followBolt(along: Value, seed: Value) {
    const corner = floor(seed.mul(31));
    const jagged = (at: Value, offset: number) => {
        const index = floor(at);
        const pick = (one: Value) => random(one.add(corner).add(offset)).mul(2).sub(1);
        const [here, next] = [pick(index), pick(index.add(1))];
        return { at: mix(here, next, fract(at)), slope: next.sub(here) };
    };
    const wideTurn = jagged(along.div(LARGE), 0);
    const fineTurn = jagged(along.div(SMALL), 71);
    const [wide, fine] = [0.15, 0.045];
    const chance = random(floor(along.div(LARGE)).add(corner).add(133));
    return {
        path: wideTurn.at.mul(wide).add(fineTurn.at.mul(fine)),
        slope: wideTurn.slope.mul(wide / LARGE).add(fineTurn.slope.mul(fine / SMALL)),
        ...{ fineTurn, chance, tried: fract(along.div(LARGE)) },
        isTried: ramp(0.45, 0.6, abs(chance.sub(0.5)).mul(2)),
    };
}

/**
 * The path of a bolt: one zigzag from end to end, which never changes once it is there. Every spot of it cools by its own
 * age, from white over its colour to nothing. The corners are drawn on a straight band, so that they stay sharp.
 * `large` is how many times as far it turns as that of a shot, and `bold` how many times as thick it is.
 */
export function paintBolt(
    { place, across, age, aged, seed, charged }: BoltSpot,
    { large = 1, bold = 1 } = {},
) {
    const [along, aside] = [place.div(large), across.div(large)];
    const { path, slope, fineTurn, chance, tried, isTried } = followBolt(along, seed);
    // As far as it is across, not as far as it is along the band, so that it is equally thick all the way.
    const lean = slope.mul(slope).add(1).sqrt();
    const away = abs(aside.sub(path)).div(lean);

    // From some of the large corners, another way was tried, and given up.
    const to = select(chance.greaterThan(0.5), float(1), float(-1));
    const off = aside.sub(path).sub(to.mul(tried).mul(0.24)).sub(fineTurn.at.mul(tried).mul(0.03));
    const fork = isTried.mul(ramp(1, 0.25, tried)).mul(ramp(0, 0.05, tried));

    const heat = aged.oneMinus().max(0);
    const thick = heat
        .mul(0.017)
        .add(0.007)
        .add(charged.mul(0.008))
        .mul(bold / large);
    const line = (far: Value, much: Value | number) => {
        const near = far.div(thick.mul(much));
        return near.mul(near).negate().exp();
    };
    const core = max(line(away, 1), line(abs(off).div(1.1), 0.6).mul(fork).mul(0.75));
    // Wide at first, and drawn in to the line as it cools.
    const glow = away
        .mul(mix(26, 11, heat.mul(heat)))
        .negate()
        .exp();
    const fresh = age.mul(-8).exp();
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const left = heat.max(0).pow(1.4);
    // White, then its colour, which deepens as it goes.
    const white = ramp(0.5, 0.95, heat);
    const yellow = main.mul(main).mul(1.25);
    return {
        color: mix(yellow, hot.mul(1.5), white)
            .mul(core.mul(fresh.mul(0.8).add(1)))
            .add(main.mul(glow.mul(fresh.mul(0.5).add(0.2))))
            .mul(left),
        opacity: core.mul(0.35).mul(left),
    };
}
