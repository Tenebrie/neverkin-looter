import * as THREE from 'three/webgpu';
import {
    attribute,
    cameraPosition,
    float,
    max,
    mix,
    normalWorld,
    positionGeometry,
    positionWorld,
    reflect,
    sin,
    uniform,
    vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ramp } from './colorRamp.ts';
import { tint } from './instances.ts';
import type { ModelFiles } from './modelFiles.ts';
import type { LightMap } from './lightMap.ts';
import type { StillModel } from '../renderer.ts';

type Three = readonly [number, number, number];

/** A coloured shape. Whatever stands still consists of these, merged so that it is drawn all at once. */
export interface Part {
    shape: THREE.BufferGeometry;
    color: number;
    /** How strongly it shines by itself. */
    glow?: number;
    at?: Three;
    turn?: Three;
    scale?: number | Three;
    /**
     * Its colours come with the shape, in its `color` attribute, and its shine in `glow`. Bits that
     * sway in the wind turn around `pivot` (vec3) by up to `sway.x` radians, `sway.y` times as fast
     * as lanterns. `wet` is how wet it gets in the rain, 1 in puddles.
     */
    painted?: boolean;
}

/** A model of something that stands still, ready to be put somewhere. */
export interface BuiltModel {
    parts?: Part[];
    /** What moves, if anything. */
    moving?: { object: THREE.Object3D; update: (clock: number) => void };
    /** The height its light shines from. */
    lightHeight?: number;
    /** A rectangle around it, where the ground isn't drawn, because this takes its place. */
    replacesFloor?: { width: number; depth: number };
}

/** What building a model may need, besides the model. */
export interface BuildContext {
    files: ModelFiles;
    light: LightMap;
    /** Where in the world it stands. */
    at: { x: number; z: number };
}

/** `random` returns numbers from 0 to 1, the same ones for the same place. */
export type BuildModel<Model extends StillModel = StillModel> = (
    model: Model,
    random: () => number,
    context: BuildContext,
) => BuiltModel;

/** How everything that is merged looks, besides its colours. */
export interface PartsLook {
    /** Rain-wet: what is made to get wet darkens, shines and has puddles that mirror the lights. */
    isWet?: boolean;
}

/** For everything that is merged, so there is only one shader to prepare. */
export function createPartsMaterial(light: LightMap, { isWet = false }: PartsLook = {}) {
    const time = uniform(0);
    const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85 });
    material.positionNode = positionGeometry.add(swayInWind(time));
    let color: THREE.Node<'vec3'> = attribute<'vec3'>('color', 'vec3');
    let shine: THREE.Node<'vec3'> = vec3(0, 0, 0);
    if (isWet) {
        const wet = attribute<'float'>('wet', 'float');
        const puddle = ramp(0.85, 0.97, wet);
        // Wet surfaces darken, and puddles take on the dark blue of the sky.
        color = mix(color.mul(wet.mul(-0.3).add(1)), tint(0x101418), puddle.mul(0.45));
        material.colorNode = color;
        material.roughnessNode = mix(float(0.85), float(0.42), wet).mul(puddle.oneMinus());
        // The lamps around, mirrored: a soft sheen on wet decks, a sharp image in puddles, which
        // also mirror the night sky a little.
        const toLight = light.toLight();
        const toEye = cameraPosition.sub(positionWorld).normalize();
        const mirrored = reflect(toEye.negate(), normalWorld);
        const facing = max(mirrored.dot(toLight), 0);
        const sheen = facing.pow(14).mul(0.5).add(facing.pow(50).mul(5).mul(puddle));
        shine = light
            .at()
            .rgb.mul(sheen)
            .mul(ramp(0.3, 0.6, wet))
            .add(tint(0x18222c).mul(puddle.mul(0.12)));
    }
    material.emissiveNode = color
        .mul(attribute<'float'>('glow', 'float').add(light.onSurface()))
        .add(shine);
    return { material, setTime: (clock: number) => (time.value = clock) };
}

/**
 * How far bits that hang move, turning around what they hang from, by a slow, uneven gust that
 * differs from place to place, and a ripple that runs along cloth.
 */
function swayInWind(time: THREE.UniformNode<'float', number>): THREE.Node<'vec3'> {
    const sway = attribute<'vec2'>('sway', 'vec2');
    const pivot = attribute<'vec3'>('pivot', 'vec3');
    const away = positionGeometry.sub(pivot);
    const phase = pivot.x.mul(0.6).add(pivot.z.mul(0.9));
    const clock = time.mul(sway.y).mul(1.6);
    // Around x, which swings towards and away from the camera, and around z, half as far.
    const alongX = sin(clock.add(phase))
        .mul(0.6)
        .add(sin(clock.mul(1.73).add(phase.mul(1.9)).add(1.3)).mul(0.4))
        .mul(sway.x);
    const alongZ = sin(clock.mul(0.81).add(phase.mul(1.4)).add(2.1))
        .mul(0.6)
        .add(sin(clock.mul(2.37).add(phase.mul(0.7))).mul(0.4))
        .mul(sway.x.mul(0.5));
    const hang = max(away.y.negate(), 0);
    const ripple = sin(clock.mul(2.6).add(positionGeometry.x.mul(5)).add(phase))
        .mul(hang.mul(hang))
        .mul(sway.x.mul(0.35));
    // A small turn: the cross product of the turn with the way from the pivot.
    return vec3(
        alongZ.negate().mul(away.y),
        alongZ.mul(away.x).sub(alongX.mul(away.z)),
        alongX.mul(away.y).add(ripple),
    );
}

export function createMatrix({
    at = [0, 0, 0],
    turn = [0, 0, 0],
    scale = 1,
}: Omit<Part, 'shape' | 'color'>) {
    return new THREE.Matrix4().compose(
        new THREE.Vector3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
        typeof scale === 'number'
            ? new THREE.Vector3(scale, scale, scale)
            : new THREE.Vector3(...scale),
    );
}

/** Merges parts that have been placed in the world. */
export function mergeParts(
    parts: readonly { part: Part; place: THREE.Matrix4 }[],
): THREE.BufferGeometry {
    const color = new THREE.Color();
    const shapes = parts.map(({ part, place }) => {
        // Without shared corners, every face is flat.
        const shape = part.shape.index ? part.shape.toNonIndexed() : part.shape.clone();
        shape.deleteAttribute('uv');
        shape.deleteAttribute('normal');
        shape.applyMatrix4(createMatrix(part).premultiply(place));
        shape.computeVertexNormals();
        if (part.painted) {
            // What the bits hang from moves with them.
            const pivot = shape.getAttribute('pivot');
            pivot.applyMatrix4(createMatrix(part).premultiply(place));
            return shape;
        }
        const count = shape.getAttribute('position').count;
        color.set(part.color);
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
        shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const glows = new Float32Array(count).fill(part.glow ?? 0);
        shape.setAttribute('glow', new THREE.BufferAttribute(glows, 1));
        shape.setAttribute('pivot', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
        shape.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        shape.setAttribute('wet', new THREE.BufferAttribute(new Float32Array(count), 1));
        return shape;
    });
    const merged = mergeGeometries(shapes);
    for (const shape of shapes) shape.dispose();
    return merged;
}
