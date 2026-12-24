import * as THREE from 'three/webgpu';

// Bodies that tip over one way while they face another, as in a dodge.

/** How far around those bodies are turned that are tipped over, as their rotation no longer says it. */
const turns = new WeakMap<THREE.Object3D, number>();

const UP = new THREE.Vector3(0, 1, 0);
const ASIDE = new THREE.Vector3(0, 0, 1);
const [tip, back] = [new THREE.Quaternion(), new THREE.Quaternion()];

/** Turns a body to where it faces, and tips it over towards `heading`, by an angle. */
export function tipBody(
    body: THREE.Object3D,
    facing: number,
    heading: number,
    angle: number,
): void {
    if (angle === 0) {
        turns.delete(body);
        body.rotation.set(0, -facing, 0);
        return;
    }
    turns.set(body, -facing);
    tip.setFromAxisAngle(ASIDE, -angle);
    back.setFromAxisAngle(UP, heading - facing);
    body.quaternion.setFromAxisAngle(UP, -heading).multiply(tip).multiply(back);
}

/** How far around a body is turned, also while it is tipped over. */
export const getBodyTurn = (body: THREE.Object3D): number => turns.get(body) ?? body.rotation.y;
