import * as THREE from 'three/webgpu';
import {
    abs,
    attribute,
    floor,
    hash,
    max,
    mx_noise_float,
    positionWorld,
    uniform,
    vec2,
    vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ramp } from './colorRamp.ts';
import { discardObject } from './discardObject.ts';
import { createFloorMaterial } from './floorPaint.ts';
import type { LightMap } from './lightMap.ts';
import type { PlacedLight } from './lightPool.ts';

// What comes in through windows lies on the floor as long ovals, all of them drawn at once.

/** A little above the floor, and below everything that effects paint on it. */
const HEIGHT = 0.014;
const ORDER = -8;
/** How far the soft light around an oval reaches, where 1 is its edge. */
const AROUND = 1.5;
/** How far the ovals lean to one side, for each metre into the room. */
const LEAN = -0.2;
/** How far in front of what it shines from an oval begins. That is close to the wall. */
const START = -0.35;

/** One oval as a flat square with its own coordinates, 0 in the middle and 1 at its edges. */
function buildOval({ x, z, turn = 0, color, window }: PlacedLight): THREE.BufferGeometry[] {
    if (!window) return [];
    const { width, length } = window;
    const shape = new THREE.PlaneGeometry(2 * AROUND, 2 * AROUND).rotateX(-Math.PI / 2);
    const corners = shape.getAttribute('position');
    const [spots, tints] = [new Float32Array(8), new Float32Array(12)];
    const tint = new THREE.Color(color);
    for (let i = 0; i < corners.count; i++) {
        const [across, along] = [corners.getX(i), corners.getZ(i)];
        spots.set([across, along], i * 2);
        tint.toArray(tints, i * 3);
        const away = START + (length / 2) * (1 + along);
        corners.setXYZ(i, (width / 2) * across + LEAN * away, HEIGHT, away);
    }
    shape.setAttribute('spot', new THREE.BufferAttribute(spots, 2));
    shape.setAttribute('tint', new THREE.BufferAttribute(tints, 3));
    return [shape.rotateY(turn).translate(x, 0, z)];
}

function createWindowMaterial({ strength }: Pick<LightMap, 'strength'>) {
    const time = uniform(0);
    const material = createFloorMaterial();
    const spot = attribute<'vec2'>('spot', 'vec2');
    const point = positionWorld.xz;
    const away = spot.length();
    // The bars of the window, whose shadows get softer the further they fall.
    const blur = spot.y.add(1).mul(0.03).add(0.035);
    const bars = max(
        ramp(blur.mul(1.7), blur.mul(0.5), abs(spot.x)),
        ramp(blur.mul(1.7), blur.mul(0.5), abs(spot.y.add(0.12))),
    );
    // Uneven glass: a few large facets, each a little brighter or darker.
    const facet = floor(
        vec2(spot.x.add(spot.y.mul(0.5)).mul(1.3), spot.y.sub(spot.x.mul(0.6)).mul(1.7)),
    );
    const shard = hash(
        facet.x
            .mul(17)
            .add(facet.y.mul(41))
            .add(floor(point.x.div(4)).mul(7))
            .add(900),
    );
    // The sea above moves, so bright veins wander through the light.
    const drift = time.mul(0.16);
    const vein = (scale: number, way: number) =>
        abs(mx_noise_float(vec3(point.mul(scale).add(drift.mul(way)), drift.mul(1.4))));
    const veins = ramp(0.2, 0.0, vein(0.9, 1).add(vein(1.7, -0.8).mul(0.55)));
    const inside = ramp(1.03, 0.9, away)
        .mul(bars.mul(-0.75).add(1))
        .mul(shard.mul(0.45).add(0.72))
        .mul(veins.mul(0.75).add(0.85))
        // It gets weaker on its way into the room.
        .mul(spot.y.mul(-0.22).add(0.8));
    const halo = ramp(AROUND, 0.5, away).mul(0.16);
    const lit = inside.add(halo).mul(strength);
    material.colorNode = attribute<'vec3'>('tint', 'vec3').mul(lit).mul(0.17);
    material.opacityNode = lit.mul(0.3).add(1);
    return { material, time };
}

/** Draws what lies on the floor of all lights that come from windows. */
export function createWindowLights(scene: THREE.Scene, light: Pick<LightMap, 'strength'>) {
    const { material, time } = createWindowMaterial(light);
    const build = (lights: readonly PlacedLight[]): THREE.Mesh | undefined => {
        const shapes = lights.flatMap(buildOval);
        if (shapes.length === 0) return undefined;
        const mesh = new THREE.Mesh(mergeGeometries(shapes), material);
        mesh.renderOrder = ORDER;
        return mesh;
    };
    let shown: THREE.Mesh | undefined;
    const sample = build([
        {
            ...{ color: 0xffffff, intensity: 0, range: 0, x: 0, height: 0, z: 0 },
            window: { width: 1, length: 1 },
        },
    ]);
    return {
        /** One of them, to prepare the shader with. */
        sample: sample ?? new THREE.Object3D(),
        /** Takes the place of whatever was shown before. */
        show(lights: readonly PlacedLight[]): void {
            if (shown) discardObject(shown);
            shown = build(lights);
            if (shown) scene.add(shown);
        },
        setTime: (clock: number) => (time.value = clock),
    };
}
