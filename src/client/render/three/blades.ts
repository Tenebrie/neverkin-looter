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

/** What the paint of a blade goes by. */
interface Sweep {
    /** From where the swing begins to where it ends, from 0 to 1. */
    u: THREE.Node<'float'>;
    /** From its inner side to its edge, from 0 to 1. */
    v: THREE.Node<'float'>;
    /** How far the blade is past here, as a part of the arc. Below 0 where it has yet to come. */
    behind: THREE.Node<'float'>;
    /** How much is left here of what it leaves behind it, from 1 down to 0. */
    swept: THREE.Node<'float'>;
    /** Of the whole swing, from 0 to 1. */
    progress: THREE.Node<'float'>;
    seed: THREE.Node<'float'>;
}
interface BladeLook {
    /** How deep it reaches in from its edge, as a part of the radius. */
    width: number;
    material: THREE.MeshBasicNodeMaterial;
    paint: (sweep: Sweep) => { color: THREE.Node<'vec3'>; opacity: THREE.Node<'float'> };
}

/**
 * Blades that sweep along an arc, made of light unless their look is another. `place` is x, height, z and facing. `shape` is radius,
 * arc, tilt and how many separate claws there are. `state` is progress, seed, brightness and which
 * way it goes: 1 or -1.
 */
export function createBlades(scene: THREE.Scene, look?: BladeLook) {
    const place = four('place');
    const shape = four('shape');
    const state = four('state');
    const material = look?.material ?? createGlowingMaterial();

    const along = positionGeometry.x.add(0.5);
    const across = positionGeometry.y.add(0.5);
    const angle = place.w.add(along.sub(0.5).mul(shape.y).mul(state.w));
    // Thin at both ends, like a crescent.
    const width = sin(along.mul(Math.PI))
        .max(0)
        .pow(0.6)
        .mul(look?.width ?? 0.62)
        .add(0.04);
    const reach = shape.x.mul(across.oneMinus().mul(width).oneMinus());
    const lift = along.sub(0.5).mul(shape.z).add(across.oneMinus().mul(0.25));
    material.positionNode = vec3(
        place.x.add(cos(angle).mul(reach)),
        max(place.y.add(lift), 0.08),
        place.z.add(sin(angle).mul(reach)),
    );

    const u = uv().x;
    const v = uv().y;
    const head = state.x.mul(2.6).clamp(0, 1).oneMinus().max(0).pow(2).oneMinus().mul(1.15);
    const behind = head.sub(u);
    const swept = ramp(0, 0.04, behind).mul(behind.mul(2.2).negate().exp());
    if (look) {
        const [progress, seed] = [state.x, state.y];
        const { color, opacity } = look.paint({ u, v, behind, swept, progress, seed });
        // Additive ones are lit by their opacity, and the others by their colour.
        const isGlowing = material.blending === THREE.AdditiveBlending;
        const shown = opacity.clamp(0, 1);
        material.colorNode = color.mul(state.z).mul(isGlowing ? 1 : shown);
        material.opacityNode = shown;
        return createBladeLayer(scene, material);
    }
    const streaks = mx_noise_float(vec3(u.mul(2.5).sub(state.x.mul(3)), v.mul(13), state.y));
    const eaten = ramp(state.x.mul(1.5).sub(0.75), state.x.mul(1.5).sub(0.35), streaks.add(0.5));
    const edge = ramp(0.75, 0.97, v).mul(ramp(1, 0.985, v));
    const body = v.max(0).pow(1.8).mul(streaks.mul(0.9).add(0.55)).clamp(0, 1);
    const claws = ramp(0.55, 0.95, sin(v.mul(shape.w).mul(Math.PI)).abs());
    const blade = select(shape.w.greaterThan(1), claws, body.add(edge.mul(2.4)));
    const tip = ramp(0.16, 0, abs(behind.sub(0.05)))
        .mul(v.max(0).pow(3))
        .mul(2);
    const strength = blade.add(tip).mul(swept).mul(eaten).mul(state.x.oneMinus()).mul(state.z);
    const heat = edge
        .add(tip)
        .add(select(shape.w.greaterThan(1), claws.mul(0.4), 0))
        .clamp(0, 1);
    material.colorNode = mix(four('main').xyz, four('hot').xyz, heat);
    material.opacityNode = strength;

    return createBladeLayer(scene, material);
}

function createBladeLayer(scene: THREE.Scene, material: THREE.Material) {
    const strip = new THREE.PlaneGeometry(1, 1, 48, 8);
    const names = ['place', 'shape', 'state', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 256);
    layer.mesh.renderOrder = 5;
    return layer;
}
