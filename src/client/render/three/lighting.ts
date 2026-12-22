import * as THREE from 'three/webgpu';
import { DynamicLighting } from 'three/examples/jsm/lighting/DynamicLighting.js';

/** More than the lights that move, see `lightPool.ts` and `lights.ts`. */
const MOST = 16;

/**
 * Has each pixel go through the lights that are on, rather than all that there are. Lights without
 * shadows can then come and go, where three.js would otherwise rebuild every lit material.
 */
export function useOnlyLitLights(renderer: THREE.WebGPURenderer, scene: THREE.Scene): void {
    const lighting = new DynamicLighting({ maxPointLights: MOST });
    renderer.lighting = lighting;
    // Materials are built for the kinds of light there have been, so there has been one of each.
    lighting.getNode(scene).setLights([new THREE.PointLight(), new THREE.AmbientLight()]);
}
