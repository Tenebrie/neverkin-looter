import * as THREE from 'three/webgpu';
import { float, mix, mx_noise_float, uv, vec3 } from 'three/tsl';
import { createBillboard } from '../billboard.ts';
import { ramp } from '../colorRamp.ts';
import type { Effect } from '../effects.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { createCrowdDimmer, followPresence } from '../markPresence.ts';
import type { Stage } from '../stage.ts';

/** How far the glare reaches to each side, for each metre of who has it, and never less than that of someone small. */
const SIZE = { least: 0.3, perRadius: 0.45 };

/** So many shine in full. More would hide who stands among them. */
const FEW = 8;

/** Too much light in the eyes of whoever is blinded: a soft band across the head, like the sun low on a wet road. */
export function createGlare(stage: Stage): Effect {
    const bands = stage.layer(createBands(stage.scene));
    const dim = createCrowdDimmer(stage, FEW);
    return ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const follow = followPresence(stage, 0.45);
        return (effect, seconds) => {
            const { position, radius, height = 1, facing } = effect;
            const { shown } = follow(effect, seconds);
            const bright = 0.2 + 0.8 * dim();
            const size = SIZE.least + radius * SIZE.perRadius;
            // Where the eyes are, on those who carry their heads ahead of them as well.
            const ahead = radius * 0.2;
            bands.add(
                [
                    position.x + Math.cos(facing) * ahead,
                    height * 0.74,
                    position.y + Math.sin(facing) * ahead,
                    size * (0.75 + 0.25 * shown),
                ],
                [seed, stage.clock * 0.35, shown * bright, 0],
                ...([hot, main] as const),
            );
        };
    };
}

/** `place` is the middle and half the width, and `state` a seed, the time and how much of it shows. */
function createBands(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, float(0), 0.5);
    const point = uv().mul(2).sub(1);
    // Light drifts through it, too slowly to flicker.
    const drift = mx_noise_float(
        vec3(point.x.mul(1.6).add(state.x), point.y.mul(3), state.y.add(state.x)),
    );
    const across = point.y.mul(drift.mul(0.5).add(4.2));
    const along = point.x.mul(1.75);
    const band = across.mul(across).add(along.mul(along)).negate().exp();
    const core = across.mul(across).mul(4).add(along.mul(along).mul(2.4)).negate().exp();
    // Fine rays, as from a lamp that one looks into.
    const spread = point.length();
    const haze = spread.mul(spread).mul(-5).exp().mul(0.22);
    const light = band
        .mul(0.75)
        .add(haze)
        .mul(drift.mul(0.35).add(0.9))
        .mul(ramp(1, 0.75, spread));
    const color = mix(four('main').xyz, four('hot').xyz, core).mul(light.add(core.mul(0.7)));
    material.colorNode = color.mul(state.z);
    material.opacityNode = light.mul(0.55).mul(state.z).clamp(0, 1);
    const square = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, square, material, ['place', 'state', 'hot', 'main'], 128);
    layer.mesh.renderOrder = 6;
    return layer;
}
