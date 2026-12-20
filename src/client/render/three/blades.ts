import * as THREE from 'three/webgpu';
import {
    abs,
    cos,
    max,
    mix,
    mx_noise_float,
    positionGeometry,
    select,
    sin,
    uv,
    vec3,
} from 'three/tsl';
import { createLayer, four, createGlowingMaterial } from './instances.ts';
import { ramp } from './colorRamp.ts';

/**
 * Blades of light that sweep along an arc. `place` is x, height, z and facing. `shape` is radius,
 * arc, tilt and how many separate claws there are. `look` is progress, seed, brightness and which
 * way it goes: 1 or -1.
 */
export function createBlades(scene: THREE.Scene) {
    const place = four('place');
    const shape = four('shape');
    const look = four('look');
    const material = createGlowingMaterial();

    const along = positionGeometry.x.add(0.5);
    const across = positionGeometry.y.add(0.5);
    const angle = place.w.add(along.sub(0.5).mul(shape.y).mul(look.w));
    // Thin at both ends, like a crescent.
    const width = sin(along.mul(Math.PI)).pow(0.6).mul(0.62).add(0.04);
    const reach = shape.x.mul(across.oneMinus().mul(width).oneMinus());
    const lift = along.sub(0.5).mul(shape.z).add(across.oneMinus().mul(0.25));
    material.positionNode = vec3(
        place.x.add(cos(angle).mul(reach)),
        max(place.y.add(lift), 0.08),
        place.z.add(sin(angle).mul(reach)),
    );

    const u = uv().x;
    const v = uv().y;
    const head = look.x.mul(2.6).clamp(0, 1).oneMinus().pow(2).oneMinus().mul(1.15);
    const behind = head.sub(u);
    const swept = ramp(0, 0.04, behind).mul(behind.mul(2.2).negate().exp());
    const streaks = mx_noise_float(vec3(u.mul(2.5).sub(look.x.mul(3)), v.mul(13), look.y));
    const eaten = ramp(look.x.mul(1.5).sub(0.75), look.x.mul(1.5).sub(0.35), streaks.add(0.5));
    const edge = ramp(0.75, 0.97, v).mul(ramp(1, 0.985, v));
    const body = v.pow(1.8).mul(streaks.mul(0.9).add(0.55)).clamp(0, 1);
    const claws = ramp(0.55, 0.95, sin(v.mul(shape.w).mul(Math.PI)).abs());
    const blade = select(shape.w.greaterThan(1), claws, body.add(edge.mul(2.4)));
    const tip = ramp(0.16, 0, abs(behind.sub(0.05)))
        .mul(v.pow(3))
        .mul(2);
    const strength = blade.add(tip).mul(swept).mul(eaten).mul(look.x.oneMinus()).mul(look.z);
    const heat = edge
        .add(tip)
        .add(select(shape.w.greaterThan(1), claws.mul(0.4), 0))
        .clamp(0, 1);
    material.colorNode = mix(four('main').xyz, four('hot').xyz, heat);
    material.opacityNode = strength;

    const strip = new THREE.PlaneGeometry(1, 1, 48, 8);
    const names = ['place', 'shape', 'look', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 256);
    layer.mesh.renderOrder = 5;
    return layer;
}
