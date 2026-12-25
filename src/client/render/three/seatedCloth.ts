import * as THREE from 'three/webgpu';
import { ramp } from './loftShapes.ts';

// How clothes lie on someone who sits astride. A cloth that hangs around the legs is made to stand in, so it is
// laid where it would come to rest: over both thighs, and in front and behind along the back of the mount.
// Legs needn't push it away then, which they can't do steadily while they point ahead.

/** How far cloth is raised in front of them and behind them, in radians from straight down. */
const RAISED = { ahead: 1.2, back: -1.22 };
/** Below the hips it takes this long to be raised all the way, in metres, so that it bends rather than folds. */
const BEND = 0.15;

const Z = new THREE.Vector3(0, 0, 1);
const [ahead, back] = [RAISED.ahead, RAISED.back].map((angle) =>
    new THREE.Quaternion().setFromAxisAngle(Z, angle),
) as [THREE.Quaternion, THREE.Quaternion];
const STRAIGHT = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const beyond = new THREE.Vector3();

/** What is seen of a thigh from the pelvis, with its length. */
interface Thigh {
    thigh: THREE.Object3D;
    side: number;
    upper: number;
}

/** Moves a point of cloth, as it is around someone who stands, to where it is when they sit. */
export function layOverThighs(point: THREE.Vector3, legs: readonly Thigh[]): void {
    const side = point.z < 0 ? -1 : 1;
    const leg = legs.find((one) => Math.sign(one.side) === side);
    if (!leg) return;
    const hip = leg.thigh.position.y;
    const down = hip - point.y;
    if (down <= 0) return;
    // From straight ahead over the thigh, which is at the side, to straight behind.
    const around = Math.abs(Math.atan2(point.z, point.x)) / (Math.PI / 2);
    if (around < 1) turn.copy(ahead).slerp(leg.thigh.quaternion, ramp(around, 0, 0.8));
    else turn.copy(leg.thigh.quaternion).slerp(back, ramp(around, 1.1, 2));
    turn.slerp(STRAIGHT, 1 - ramp(down, 0, BEND));
    // Past the knee it hangs, at the sides. In front and behind there is a mount under it.
    const past = Math.max(0, down - leg.upper);
    const hangs = past * ramp(Math.abs(around - 1), 0.7, 0.2);
    beyond.set(0, -hangs, 0);
    point.y = -(down - hangs);
    point.applyQuaternion(turn).add(beyond);
    point.y += hip;
}
