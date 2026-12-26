import * as THREE from 'three/webgpu';
import { abs, cos, floor, fract, max, mix, mx_noise_float, sin, uv, vec3 } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createLayer, createSheerMaterial, four } from './instances.ts';
import { createRibbon } from './ribbon.ts';

type Value = THREE.Node<'float'>;

/** Something random between 0 and 1 for a number. */
export const pick = (at: Value) => fract(sin(at.mul(127.1)).mul(4375.85));

/**
 * A stem with thorns on both sides in turn, lit from above. `along` and `across` are in metres, `grown` is how far the
 * thorns are out, from 0 to 1, and `thick` half as thick as the stem is.
 */
export function paintStem(along: Value, across: Value, seed: Value, grown: Value, thick: Value) {
    const cell = along.mul(8.5).add(across.mul(3));
    const index = floor(cell);
    const wild = pick(index.add(floor(seed.mul(9))));
    // One side, then the other.
    const side = fract(index.mul(0.5)).mul(4).sub(1);
    const toTip = across.mul(side);
    const height = wild.mul(0.03).add(0.032).mul(grown);
    // Broad where they come out of the stem, and leaning along it.
    const base = abs(fract(cell).sub(0.5)).mul(0.118);
    const thorn = ramp(0.004, -0.004, base.sub(height.sub(toTip).mul(0.42)))
        .mul(ramp(-0.004, 0.002, toTip))
        .mul(ramp(0.02, 0.2, grown));
    const stem = ramp(thick.add(0.004), thick.sub(0.003), abs(across));
    const lit = ramp(thick.negate(), thick, across).mul(0.7).add(0.25);
    const tip = ramp(0.45, 1, toTip.div(max(height, 0.001))).mul(thorn);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const bark = main.mul(vec3(0.42, 0.5, 0.4));
    return {
        color: mix(bark.mul(lit), hot, tip.mul(0.85)).add(main.mul(ramp(0.4, 1, lit)).mul(0.22)),
        cover: max(stem, thorn),
    };
}

/**
 * Tendrils that wind from one point to another. `from` is where one grows from and a seed, and `to` where it ends and
 * half as wide as it may be. `state` is how much of it has grown, how much is left of it, how far out it winds, and how
 * high it arches. The last number of `hot` is how much coarser it is than the thinnest: 1 is twice as thick.
 */
export function createTendrils(scene: THREE.Scene) {
    const [from, to, state] = [four('from'), four('to'), four('state')];
    const coarse = four('hot').w.add(1);
    const material = createSheerMaterial();
    const span = to.xyz.sub(from.xyz);
    const length = span.length();
    const sideways = vec3(span.z.negate(), 0, span.x).div(span.xz.length().max(0.001));
    material.vertexNode = createRibbon(
        (part) => {
            const at = part.mul(state.x);
            const wound = at.mul(length).mul(9).div(coarse).add(from.w);
            return from.xyz
                .add(span.mul(at))
                .add(sideways.mul(cos(wound).mul(state.z)))
                .add(vec3(0, sin(wound).mul(state.z), 0))
                .add(vec3(0, at.mul(at.oneMinus()).mul(4).mul(state.w), 0));
        },
        () => to.w,
    );
    const at = uv().x.mul(state.x);
    const across = uv().y.mul(2).sub(1).mul(to.w);
    // Thinner towards its tip, where the thorns are still small.
    const young = uv().x.oneMinus();
    const { color, cover } = paintStem(
        at.mul(length).div(coarse),
        across.div(coarse),
        from.w,
        ramp(0, 0.3, young),
        young.mul(0.011).add(0.003),
    );
    const dry = mx_noise_float(
        vec3(at.mul(length).mul(9), across.mul(24), from.w).div(vec3(coarse, coarse, 1)),
    )
        .mul(0.5)
        .add(0.5);
    const gone = state.y.oneMinus().mul(1.15).sub(0.05);
    const shown = cover
        .mul(ramp(gone.sub(0.02), gone.add(0.06), dry))
        .mul(ramp(0, 0.06, state.y))
        .mul(ramp(0, 0.05, uv().x));
    material.colorNode = color.mul(1.25).mul(shown);
    material.opacityNode = shown.mul(0.95);
    const strip = new THREE.PlaneGeometry(1, 1, 36, 1);
    const names = ['from', 'to', 'state', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 640);
    layer.mesh.renderOrder = 5;
    return layer;
}
