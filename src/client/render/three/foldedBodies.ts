import * as THREE from 'three/webgpu';
import type { Vec2 } from '../../../sim/world.ts';
import { createSpring } from './spring.ts';

// Bodies that a blow bends: the chest goes first, and the head and the arms come after it.

/** The joints of a body that give way to a blow. Those of the head and the arms are on that of the chest. */
export interface Folds {
    chest: THREE.Object3D;
    head?: THREE.Object3D;
    arms?: readonly THREE.Object3D[];
    /** How much of it this body does, if not all, such as one that stands on four legs or on the ground itself. */
    share?: number;
}

/** How far the chest leans for a fold of 1, in radians, and the most that it ever does. */
const CHEST = { usual: 0.5, most: 0.8 };
/** How far a head and arms are behind what holds them, as so many times the angle between them, and the most of it. */
const HEAD = { times: 1.3, most: 0.8 };
const ARMS = { times: 1.5, most: 1.1 };
/** Below this angle, nobody could see it. */
const LEAST = 0.002;

const over = new THREE.Vector3();
const [turn, above, back] = [
    new THREE.Quaternion(),
    new THREE.Quaternion(),
    new THREE.Quaternion(),
];

/** Turns a joint within the world, by an angle that says where to in x and z. */
function leanJoint(joint: THREE.Object3D, x: number, z: number, most: number): void {
    const angle = Math.hypot(x, z);
    if (angle < LEAST || !joint.parent) return;
    turn.setFromAxisAngle(over.set(z / angle, 0, -x / angle), Math.min(most, angle));
    joint.parent.getWorldQuaternion(above);
    back.copy(above).invert();
    joint.quaternion.premultiply(above).premultiply(turn).premultiply(back);
}

/** Something that hangs on a chest, and comes after it as if on a spring. */
const createFollower = (frequency: number, damping: number) => ({
    x: createSpring(frequency, damping),
    z: createSpring(frequency, damping),
});
type Follower = ReturnType<typeof createFollower>;
const follow = ({ x, z }: Follower, to: Vec2, step: number) => {
    x.update(to.x, 0, step);
    z.update(to.y, 0, step);
};
const isAtRest = ({ x, z }: Follower) =>
    Math.hypot(x.value, z.value) < LEAST && Math.hypot(x.velocity, z.velocity) < LEAST * 10;

/**
 * Bends one body. Call `undo` in every frame before anything else moves its joints, as some leave them as they are, and
 * `bend` after that.
 */
export function createFolding({ chest, head, arms = [], share = 1 }: Folds) {
    const joints = [chest, ...(head ? [head] : []), ...arms];
    const before = joints.map(() => new THREE.Quaternion());
    const [ofHead, ofArms] = [createFollower(4.6, 0.45), createFollower(3.4, 0.45)];
    let isBent = false;
    let isMoving = false;
    return {
        undo(): void {
            if (!isBent) return;
            for (const [index, joint] of joints.entries()) {
                const was = before[index];
                if (was) joint.quaternion.copy(was);
            }
            isBent = false;
        },

        bend(fold: Vec2 | undefined, step: number): void {
            if (!fold && !isMoving) return;
            for (const [index, joint] of joints.entries()) before[index]?.copy(joint.quaternion);
            isBent = true;
            const { x = 0, y = 0 } = fold ?? {};
            const lean = { x: x * CHEST.usual * share, y: y * CHEST.usual * share };
            follow(ofHead, lean, step);
            follow(ofArms, lean, step);
            isMoving = fold !== undefined || !isAtRest(ofHead) || !isAtRest(ofArms);
            leanJoint(chest, lean.x, lean.y, CHEST.most);
            // It stays where it was at first, and then goes further than the chest does.
            const { times } = HEAD;
            if (head)
                leanJoint(
                    head,
                    (ofHead.x.value - lean.x) * times,
                    (ofHead.z.value - lean.y) * times,
                    HEAD.most,
                );
            // They hang, so hands that stay behind turn an arm the other way.
            for (const arm of arms)
                leanJoint(
                    arm,
                    (lean.x - ofArms.x.value) * ARMS.times,
                    (lean.y - ofArms.z.value) * ARMS.times,
                    ARMS.most,
                );
        },
    };
}
export type Folding = ReturnType<typeof createFolding>;
