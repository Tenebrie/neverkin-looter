import * as THREE from 'three/webgpu';
import {
    cameraProjectionMatrix,
    cameraViewMatrix,
    cos,
    mix,
    mx_noise_float,
    normalize,
    positionGeometry,
    sin,
    uv,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { createBentAir, toScreen } from './bentAir.ts';
import { ramp } from './colorRamp.ts';
import { createLayer, createSheerMaterial, four } from './instances.ts';
import type { Stage } from './stage.ts';

/**
 * Rings of pressed air, upright and square to a direction. `place` is the middle and the radius. `aim` is that
 * direction, on the ground and up, how thick the ring is, and a seed. `state` is how much there is of it, and how
 * strongly it bends the picture.
 */
export function createPressureRings(stage: Stage) {
    const [place, aim, state] = [four('place'), four('aim'), four('state')];
    const turn = positionGeometry.x.mul(Math.PI * 2);
    const up = vec3(
        sin(aim.y).mul(cos(aim.x)).negate(),
        cos(aim.y),
        sin(aim.y).mul(sin(aim.x)).negate(),
    );
    const aside = vec3(sin(aim.x).negate(), 0, cos(aim.x));
    const outwards = aside.mul(cos(turn)).add(up.mul(sin(turn)));
    const uneven = mx_noise_float(vec3(cos(turn).mul(1.4), sin(turn).mul(1.4), aim.w)).mul(0.14);
    const radius = place.w.mul(uneven.add(1));
    const at = place.xyz.add(outwards.mul(radius.add(positionGeometry.y.mul(aim.z).mul(2)).max(0)));
    const vertex = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(at, 1)));

    const out = uv().y.mul(2).sub(1);
    // Seen only here and there, as an even line would look drawn.
    const swells = varying(
        ramp(
            -0.4,
            0.35,
            mx_noise_float(vec3(cos(turn).mul(1.7), sin(turn).mul(1.7), aim.w.mul(3))),
        ),
    );
    const line = ramp(0.6, 0, out.sub(0.2).abs()).max(0).pow(2).mul(swells);
    const hollow = ramp(-1, -0.1, out).mul(ramp(0.25, 0, out));
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const material = createSheerMaterial();
    material.vertexNode = vertex;
    material.colorNode = mix(main, hot, line.mul(0.6)).mul(line.mul(0.5)).mul(state.x);
    material.opacityNode = hollow.mul(0.4).add(line.mul(0.12)).mul(state.x);
    const strip = new THREE.PlaneGeometry(1, 1, 40, 1);
    const names = ['place', 'aim', 'state', 'hot', 'main'];
    const layer = stage.layer(createLayer(stage.scene, strip, material, names, 512));
    layer.mesh.renderOrder = 6;

    const seen = cameraViewMatrix.mul(vec4(outwards, 0)).xy;
    const pushed = ramp(1, 0, out.abs()).mul(state.x).mul(state.y).mul(0.08);
    const push = toScreen(normalize(seen.add(vec2(0.0001, 0))).mul(pushed), place.xyz);
    stage.bend(layer, createBentAir(vertex, push));
    return layer;
}
