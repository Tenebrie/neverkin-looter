import * as THREE from 'three/webgpu';
import {
    attribute,
    cameraPosition,
    float,
    max,
    mix,
    normalMap,
    normalWorld,
    normalWorldGeometry,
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
import type { SurfacePictures } from './surfacePictures.ts';
import { readSurface } from './surfacePictures.ts';
import { WIND } from './wind.ts';
import type { LightMap } from './lightMap.ts';
import type { Vec2 } from '../../../sim/world.ts';
import type { StillModel, WornView } from '../renderer.ts';
import { weather } from './wornSurface.ts';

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
     * as lanterns, and ripple by `sway.z`, which is 0 for stiff things and 1 for cloth. `surface` is how wet it gets in the rain (1 in puddles), and whether it is metal.
     */
    painted?: boolean;
    /** Painted, and made of the shared surfaces: its normals, `uv` and `weathering` come with it too, see `ModelFile.covered`. */
    covered?: boolean;
}

/** A model of something that stands still, ready to be put somewhere. */
export interface BuiltModel {
    parts?: Part[];
    /** Those of it that one sees through, as panes of glass. */
    glass?: Part[];
    /** Those of it that are made of the shared surfaces. */
    covered?: Part[];
    /**
     * What moves, if anything. `focus` is where our own character is, in the world, and `dropped` where things
     * have just been dropped.
     */
    moving?: {
        object: THREE.Object3D;
        update: (clock: number, focus: Vec2, dropped?: readonly Vec2[]) => void;
        /** Has it wear these, and its own clothes wherever they leave a place free. */
        dress?: (worn: readonly WornView[]) => void;
    };
    /** The height its light shines from, above its middle. */
    lightHeight?: number;
    /** Where its light shines from instead, if that isn't above its middle. */
    lightAt?: THREE.Vector3;
}

/** What building a model may need, besides the model. */
export interface BuildContext {
    files: ModelFiles;
    /** For what is lit as actors are. */
    createMaterial: (color: number) => THREE.MeshStandardNodeMaterial;
}

/** `random` returns numbers from 0 to 1, the same ones for the same place. */
export type BuildModel<Model extends StillModel = StillModel> = (
    model: Model,
    random: () => number,
    context: BuildContext,
) => BuiltModel;

/** How everything that is merged looks, besides its colours. */
export interface PartsLook {
    /** Rain-wet: what is made to get wet darkens, shines more and has puddles that mirror lights. */
    isWet?: boolean;
    /** For parts that are `covered`: the pictures of what they are made of. */
    surfaces?: SurfacePictures;
    /** For walls, which have no light inside of them. */
    wall?: {
        /** Where on the ground the light is read that falls on it. */
        before: THREE.Node<'vec2'>;
        /** What it shows of itself where no lamp reaches it. */
        shade: number;
    };
}

/** How much of the light in front of a wall it shows whichever way its faces are turned. */
const ALONG_WALLS = 0.3;

/** How brightly the shared surfaces mirror the lamps around where they are smooth. */
const SHEEN = 0.8;

/** For everything that is merged, so there is only one shader to prepare. What is `covered` has one of its own. */
export function createPartsMaterial(
    light: LightMap,
    { isWet = false, surfaces, wall }: PartsLook = {},
) {
    const before = wall?.before ?? positionWorld.xz;
    const time = uniform(0);
    const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true });
    material.positionNode = positionGeometry.add(swayInWind(time));
    // What is covered has two of its `edges` here, and the third with its weathering, as there may only be eight attributes.
    const packed = attribute<'vec4'>('surface', 'vec4');
    const surface = surfaces ? packed : attribute<'vec2'>('surface', 'vec2');
    const wet = surface.x;
    const metal = surface.y;
    // What is made for the weather, such as decks, is matte when it isn't metal.
    const isMadeForWeather = ramp(0, 0.05, wet);
    const toLight = light.toLight(before);
    const toEye = cameraPosition.sub(positionWorld).normalize();
    /** How directly one looks at the lamps in a mirror that faces this way. */
    const getFacing = (normal: THREE.Node<'vec3'>) =>
        max(reflect(toEye.negate(), normal).dot(toLight), 0);
    const facing = getFacing(normalWorld);
    const painted = attribute<'vec3'>('color', 'vec3');
    const weathering = attribute<'vec4'>('weathering', 'vec4');
    const edges = vec3(packed.z, packed.w, weathering.w);
    const covering = surfaces && readSurface(surfaces, weathering.xyz, edges);
    // The shared surfaces bring wear of their own.
    const { color: weathered, polish } = covering
        ? { color: painted.mul(covering.tint), polish: float(0) }
        : weather(painted);
    let color = weathered;
    // Damp steel: a little metallic, with a soft sheen of the lamps around.
    let shine: THREE.Node<'vec3'> = light.at(before).rgb.mul(
        facing
            .max(0)
            .pow(10)
            .mul(metal.mul(0.15).add(polish.mul(0.04))),
    );
    material.metalnessNode = metal.mul(0.12);
    let roughness: THREE.Node<'float'> = mix(
        mix(float(0.85), float(1), isMadeForWeather),
        float(0.6),
        metal,
    );
    if (covering) {
        const damp = weathering.z;
        material.normalNode = normalMap(covering.relief);
        roughness = covering.roughness.mul(damp.mul(-0.32).add(1)).max(covering.matte);
        // The lamps are no lights of three.js, so what is smooth mirrors them here, the smoother the smaller.
        const gloss = roughness.oneMinus();
        const mirrored = facing.max(0).pow(gloss.mul(26).add(5)).mul(gloss.mul(gloss)).mul(SHEEN);
        // In the rain, the water does.
        const dry = isWet ? wet.oneMinus() : float(1);
        shine = shine.add(light.at(before).rgb.mul(mirrored).mul(dry));
    }
    if (isWet) {
        const puddle = ramp(0.85, 0.97, wet);
        // Wet surfaces darken, and puddles take on the dark blue of the sky.
        color = mix(color.mul(wet.mul(-0.15).add(1)), tint(0x101418), puddle.mul(0.3));
        roughness = mix(roughness, float(0.15), puddle).sub(wet.mul(0.1));
        // A soft sheen of the lamps on wet decks, a sharper image in puddles, which also mirror the
        // night sky a little.
        // It is the water that shines, which lies level over whatever grain is below, or that would glitter.
        const onWater = getFacing(normalWorldGeometry);
        const sheen = onWater
            .max(0)
            .pow(14)
            .mul(0.25)
            .add(onWater.max(0).pow(50).mul(2.5).mul(puddle));
        shine = shine.add(
            light
                .at(before)
                .rgb.mul(sheen)
                .mul(ramp(0.3, 0.6, wet))
                .add(tint(0x18222c).mul(puddle.mul(0.06))),
        );
    }
    material.colorNode = color;
    material.roughnessNode = roughness;
    let lit: THREE.Node<'vec3'> = light.onSurface(before);
    // Walls also show some of the light that passes along them.
    if (wall) lit = lit.add(light.at(before).rgb.mul(ALONG_WALLS)).add(tint(wall.shade));
    if (!covering) lit = lit.add(attribute<'float'>('glow', 'float'));
    material.emissiveNode = color.mul(lit).add(shine);
    return { material, setTime: (clock: number) => (time.value = clock) };
}

/**
 * How far bits that hang move, turning around what they hang from: they lean a little downwind,
 * swing in a slow, uneven gust that differs from place to place, and cloth ripples.
 */
function swayInWind(time: THREE.UniformNode<'float', number>): THREE.Node<'vec3'> {
    const sway = attribute<'vec3'>('sway', 'vec3');
    const pivot = attribute<'vec3'>('pivot', 'vec3');
    const away = positionGeometry.sub(pivot);
    const phase = pivot.x.mul(0.6).add(pivot.z.mul(0.9));
    const clock = time.mul(sway.y).mul(1.6);
    const downwind = sin(clock.add(phase))
        .mul(0.4)
        .add(sin(clock.mul(1.73).add(phase.mul(1.9)).add(1.3)).mul(0.3))
        .add(0.3)
        .mul(sway.x);
    const across = sin(clock.mul(0.81).add(phase.mul(1.4)).add(2.1))
        .mul(0.6)
        .add(sin(clock.mul(2.37).add(phase.mul(0.7))).mul(0.4))
        .mul(sway.x.mul(0.4));
    // Turning around the axis across the wind pushes things downwind, and the other way across it.
    const [windX, windZ] = WIND;
    const turnX = across.mul(windX).sub(downwind.mul(windZ));
    const turnZ = downwind.mul(windX).add(across.mul(windZ));
    const hang = max(away.y.negate(), 0);
    const ripple = sin(clock.mul(2.6).add(positionGeometry.x.mul(5)).add(phase))
        .mul(hang.mul(hang))
        .mul(sway.x.mul(0.35))
        .mul(sway.z);
    // A small turn: the cross product of the turn with the way from the pivot.
    return vec3(
        turnZ.negate().mul(away.y),
        turnZ.mul(away.x).sub(turnX.mul(away.z)),
        turnX.mul(away.y),
    ).add(vec3(windX, 0, windZ).mul(ripple));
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

/** Puts a model at a place in the world, turned as `Prop.turn` says. */
export const createPlace = ({ x, y }: Readonly<Vec2>, turn: number, scale = 1): THREE.Matrix4 =>
    new THREE.Matrix4()
        .makeRotationY(turn)
        .scale(new THREE.Vector3(scale, scale, scale))
        .setPosition(x, 0, y);

/** Merges parts that have been placed in the world. */
export function mergeParts(
    parts: readonly { part: Part; place: THREE.Matrix4 }[],
): THREE.BufferGeometry {
    const color = new THREE.Color();
    const shapes = parts.map(({ part, place }) => {
        // Without shared corners, every face is flat.
        const shape = part.shape.index ? part.shape.toNonIndexed() : part.shape.clone();
        if (!part.covered) {
            shape.deleteAttribute('uv');
            shape.deleteAttribute('normal');
        }
        shape.applyMatrix4(createMatrix(part).premultiply(place));
        if (!part.covered) shape.computeVertexNormals();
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
        shape.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
        shape.setAttribute('surface', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        return shape;
    });
    return mergeGeometries(shapes);
}
