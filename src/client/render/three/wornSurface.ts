import * as THREE from 'three/webgpu';
import { mix, normalWorld, positionWorld, step, uniform, vec2 } from 'three/tsl';
import { tunable } from '../../tuning.ts';
import { ramp } from './colorRamp.ts';
import type { FloorNoise } from './floorNoise.ts';
import { createFloorNoise } from './floorNoise.ts';
import { tint } from './instances.ts';

// What years at sea did to everything that stands still: stains, streaks where rain runs down, grime where things meet
// the ground, and wood and metal that aren't the same all over. It sticks to places in the world, so it needs nothing
// of the models, and is for nobody who moves.

const amount = tunable('surface.wear', 0, {
    least: 0,
    most: 2,
    help: 'How stained and weathered decks, walls and props are',
});
const strength = uniform(0).onRenderUpdate(() => amount.value);

/** Metres that one bump of each kind of noise is wide, for how much larger than usual they are read. */
const LARGER = { stains: 2.4, grain: 0.9 };
/** Streaks are this much longer than wide. */
const LONG = 6;
/** How high grime creeps up what stands on the ground, in metres. */
const CREEPS = 0.7;
const GRIME = 0x1d1c1a;

/** One picture for all, once anything needs it. */
let noise: FloorNoise | undefined;

export interface Weathered {
    color: THREE.Node<'vec3'>;
    /** How much it was rubbed smooth, which mirrors the lamps around, from 0 to about 1. */
    polish: THREE.Node<'float'>;
}

/** `color` as it is after years outside. The ground is at a height of 0. */
export function weather(color: THREE.Node<'vec3'>): Weathered {
    noise ??= createFloorNoise();
    const { x, y, z } = positionWorld;
    const isFlat = step(0.6, normalWorld.y.abs());
    // Along the wall, whichever way it faces, and down it.
    const upright = vec2(x.add(z), y.div(LONG));
    const spot = mix(upright, vec2(x, z), isFlat);
    const stains = noise.at(positionWorld.xz.add(vec2(y, y.mul(0.6))).div(LARGER.stains));
    const grain = noise.at(spot.div(LARGER.grain));
    // Stains with an edge, as if painted, and a second, darker one inside of the large ones. Soft ones look like clouds.
    const cloudy = stains.x
        .add(stains.y.mul(0.5))
        .add(grain.y.mul(0.22))
        .add(grain.w.mul(0.16))
        .toVar();
    const stained = ramp(0.13, 0.19, cloudy)
        .mul(0.6)
        .add(ramp(0.27, 0.32, cloudy).mul(0.4));
    // Where feet and hands have rubbed it lighter, in short strokes.
    const rubbed = ramp(0.2, 0.27, grain.x.mul(0.6).add(grain.z.mul(0.55)).sub(cloudy.mul(0.4)));
    const low = ramp(CREEPS, 0, y.add(grain.x.mul(0.6))).mul(isFlat.oneMinus());
    const grime = stained.mul(0.34).add(low.mul(0.45)).mul(strength).clamp(0, 0.85);
    const uneven = stains.z.mul(0.2).add(rubbed.mul(0.08)).mul(strength).add(1);
    return {
        color: mix(color.mul(uneven), color.mul(0.4).add(tint(GRIME).mul(0.25)), grime),
        polish: rubbed.mul(stained.oneMinus()).mul(strength),
    };
}
