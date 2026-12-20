import * as THREE from 'three/webgpu';
import type { LightLook } from '../renderer.ts';

/** Changing the number of lights makes three.js rebuild every lit material, so it stays the same. */
const COUNT = 5;
/** Lights further away than this are off, and those much closer are at full strength. */
const FAR = 17;
const NEAR = 11;

export interface PlacedLight extends LightLook {
  x: number;
  height: number;
  z: number;
}

/** Shares a few lights between everything that shines, closest to the camera's focus first. */
export function createLightPool(scene: THREE.Scene) {
  const lights = Array.from({ length: COUNT }, () => {
    const light = new THREE.PointLight(0xffffff, 0, 10);
    scene.add(light);
    return light;
  });
  return {
    show(wanted: readonly PlacedLight[], focus: { x: number; y: number }): void {
      const closest = wanted
        .map((look) => ({ look, distance: Math.hypot(look.x - focus.x, look.z - focus.y) }))
        .filter(({ distance }) => distance < FAR)
        .sort((a, b) => a.distance - b.distance);
      // Whichever is next in line would pop in, so everything fades out before that point.
      const edge = Math.min(FAR, closest[COUNT]?.distance ?? FAR);
      for (const [i, light] of lights.entries()) {
        const next = closest[i];
        light.intensity = 0;
        if (!next) continue;
        const { look, distance } = next;
        const fade = Math.min(1, Math.max(0, (edge - distance) / Math.min(FAR - NEAR, edge)) * 2);
        light.intensity = look.intensity * fade;
        light.position.set(look.x, look.height, look.z);
        light.color.set(look.color);
        light.distance = look.range;
      }
    },
  };
}
