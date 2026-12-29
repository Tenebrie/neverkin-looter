import * as THREE from 'three/webgpu';

/** The end of a leg: so far down from the joint that it hangs on, in the size of the body. */
export interface Foot {
    joint: THREE.Object3D;
    down: number;
    /** The slot of what it wears, on bodies with more than one for feet, such as `hindHooves`. */
    slot?: string;
}

/** Feet that are less far ahead than the first by this much stay on the ground while others kick, in metres. */
const TOGETHER = 0.45;

/**
 * The feet that someone kicks with, as they were last drawn: the one that is furthest ahead, and whichever are out there
 * with it. Never more than two.
 */
export function findKickingFeet(feet: readonly Foot[], facing: number): THREE.Vector3[] {
    const ahead = new THREE.Vector3(Math.cos(facing), 0, Math.sin(facing));
    const ends = feet
        .map(({ joint, down }) => {
            joint.updateWorldMatrix(true, false);
            return new THREE.Vector3(0, -down, 0).applyMatrix4(joint.matrixWorld);
        })
        .toSorted((a, b) => b.dot(ahead) - a.dot(ahead));
    const furthest = ends[0]?.dot(ahead) ?? 0;
    return ends.slice(0, 2).filter((end) => end.dot(ahead) > furthest - TOGETHER);
}
