import type * as THREE from 'three/webgpu';

/**
 * Has everything in a body cast shadows and take them, whatever it was just dressed in. Parts too thin
 * to cast one worth drawing say so with `userData.castsShadow`, see `ratModel.ts`.
 */
export function shadeBody(body: THREE.Object3D): void {
    body.traverse((child) => {
        child.castShadow = child.userData['castsShadow'] !== false;
        child.receiveShadow = true;
    });
}
