import * as THREE from 'three/webgpu';
import { ramp } from './loftShapes.ts';

/** How far a hand is past the middle of the body, in metres, as its elbow begins to come forward and has. */
const ACROSS = { from: -0.04, to: 0.16 };
const forward = new THREE.Vector3();

/**
 * Which way an elbow points: `bend`, as it hangs, or ahead of the body once the hand reaches across it, as
 * the arm would go through the chest otherwise. All of it is as seen from the chest.
 */
export function aimElbow(
    out: THREE.Vector3,
    { shoulder, bend }: Readonly<{ shoulder: THREE.Vector3; bend: THREE.Vector3 }>,
    hand: THREE.Vector3,
): THREE.Vector3 {
    const side = Math.sign(shoulder.z);
    forward.set(0.8, -0.35, side * 0.5).normalize();
    return out
        .copy(bend)
        .lerp(forward, ramp(-side * hand.z, ACROSS.from, ACROSS.to))
        .normalize();
}
