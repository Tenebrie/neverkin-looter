import * as THREE from 'three/webgpu';
import type { Foot } from './kickingFeet.ts';

/**
 * Where feet have come down since `before`, which says for each whether it was on the ground, and is brought up to date. With a
 * slot, only those that wear what is in it. The first time, all have been where they are for long.
 */
export function findLandings(
    feet: readonly Foot[],
    down: readonly boolean[],
    slot: string | undefined,
    before: boolean[],
): THREE.Vector3[] {
    const landed: THREE.Vector3[] = [];
    for (const [index, foot] of feet.entries()) {
        const isDown = down[index] ?? true;
        const isMeant = slot === undefined || foot.slot === undefined || foot.slot === slot;
        if (isMeant && isDown && before[index] === false) {
            foot.joint.updateWorldMatrix(true, false);
            landed.push(new THREE.Vector3(0, -foot.down, 0).applyMatrix4(foot.joint.matrixWorld));
        }
        before[index] = isDown;
    }
    return landed;
}
