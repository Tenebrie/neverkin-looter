import * as THREE from 'three/webgpu';

/** What is drawn with the shape of something else, which stays when it goes. */
const borrowers = new WeakSet<THREE.Object3D>();

/**
 * Says that a mesh is drawn with the shape, and the bones, of another one. All others own theirs: whoever has a shape
 * for several takes copies of it.
 */
export function borrowShape<Mesh extends THREE.Mesh>(mesh: Mesh): Mesh {
    borrowers.add(mesh);
    return mesh;
}

/**
 * Takes something out of the scene for good, with everything in it. This is the only way to do so, which lint sees to:
 * three.js remembers whatever it has drawn, along with its shape and its material, until it is told that it is gone.
 *
 * Materials need nothing, whether others use them or not: three.js keeps nothing of a material but what it has drawn
 * with it. Disposing of one would make it prepare everything else that is drawn with it anew.
 */
export function discardObject(object: THREE.Object3D): void {
    object.removeFromParent();
    object.traverse((child) => {
        child.dispose();
        if (!(child instanceof THREE.Mesh) || borrowers.has(child)) return;
        (child as THREE.Mesh).geometry.dispose();
        if (child instanceof THREE.SkinnedMesh) (child as THREE.SkinnedMesh).skeleton.dispose();
    });
}

/** For a shape that something was drawn with, and now has another one instead. One never drawn needs nothing. */
export const discardShape = (shape: THREE.BufferGeometry): void => shape.dispose();

export const discardTexture = (texture: THREE.Texture): void => texture.dispose();

/** Takes something out of the scene that three.js is to remember, as it comes back or keeps its shader prepared. */
export const setAside = (object: THREE.Object3D): void => void object.removeFromParent();
