import * as THREE from 'three/webgpu';
import type { ModelLight } from '../renderer.ts';

/** At most this many shine at once. Every one that does takes time for each pixel. */
const COUNT = 5;
/** Lights fade out between these distances, where they no longer reach the screen. */
const FAR = 36;
const NEAR = 28;

export interface PlacedLight extends ModelLight {
    x: number;
    height: number;
    z: number;
    /** Which way it faces, if it comes from a window. As for `Prop.turn`, and 0 unless told. */
    turn?: number;
}

/** Shares a few lights between actors that shine, closest to the camera's focus first. */
export function createLightPool(scene: THREE.Scene) {
    const lights = Array.from({ length: COUNT }, () => {
        const light = new THREE.PointLight(0xffffff, 0, 10);
        scene.add(light);
        return light;
    });
    return {
        show(wanted: readonly PlacedLight[], focus: { x: number; y: number }): void {
            const closest = wanted
                .map((place) => ({
                    place,
                    distance: Math.hypot(place.x - focus.x, place.z - focus.y),
                }))
                .filter(({ distance }) => distance < FAR)
                .sort((a, b) => a.distance - b.distance);
            for (const [i, light] of lights.entries()) {
                const next = closest[i];
                // Those that are out take no time, see `lighting.ts`.
                light.visible = next !== undefined;
                if (!next) continue;
                const { place, distance } = next;
                const fade = Math.min(1, (FAR - distance) / (FAR - NEAR));
                light.intensity = place.intensity * fade;
                light.position.set(place.x, place.height, place.z);
                light.color.set(place.color);
                light.distance = place.range;
            }
        },
    };
}
