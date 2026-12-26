import * as THREE from 'three/webgpu';
import { abs, mix, uv } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createGlowingMaterial, createLayer, four } from './instances.ts';
import { createRibbon } from './ribbon.ts';

/**
 * Bodies of light, for what flies: bright and clear at the tip, and dissolving backwards without an edge. `tip` is a
 * point, and `back` is where nothing is left of it and half its width. `state` is its brightness, and how pointed
 * it is, from a drop at 0 to a thorn at 1.
 */
export function createLightBodies(scene: THREE.Scene) {
    const [tip, back, state] = [four('tip'), four('back'), four('state')];
    const material = createGlowingMaterial();
    material.vertexNode = createRibbon(
        (part) => mix(tip.xyz, back.xyz, part),
        () => back.w,
    );
    const u = uv().x;
    const v = abs(uv().y.mul(2).sub(1));
    // Round in front, as any corner there would be the hardest line of all.
    const nose = u.div(0.34).oneMinus().clamp(0, 1);
    const round = nose.mul(nose).oneMinus().max(0).sqrt();
    const outline = mix(
        round.mul(u.oneMinus().mul(0.7).add(0.3)),
        ramp(-0.02, 0.34, u).mul(0.75),
        state.y,
    ).add(0.02);
    const away = v.div(outline);
    const around = away.mul(away).mul(-3).exp();
    const core = away.mul(away).mul(-13).exp();
    const left = u.oneMinus();
    material.colorNode = four('main')
        .xyz.mul(around.mul(left.max(0).pow(1.7)))
        .add(four('hot').xyz.mul(core.mul(left.max(0).pow(3.2)).mul(1.9)));
    material.opacityNode = state.x.mul(ramp(1, 0.8, v)).mul(ramp(0, 0.1, u));
    const strip = new THREE.PlaneGeometry(1, 1, 6, 1);
    const layer = createLayer(scene, strip, material, ['tip', 'back', 'state', 'hot', 'main'], 512);
    layer.mesh.renderOrder = 6;
    return layer;
}
