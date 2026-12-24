import type * as THREE from 'three/webgpu';
import { getBodyTurn } from './tippedBodies.ts';

/** Nobody is shown with their back to where they face. */
const MOST = 2.6;

/**
 * Has a body turn to where it faces rather than being turned at once. `left` is how far it still has to
 * go, as `rotation.y`, for a group inside of the body that everything else is in.
 */
export function createTurning(body: THREE.Object3D) {
    let facing: number | undefined;
    let speed = 0;
    const turning = {
        left: 0,
        /** Moves on by a frame, the faster the more `quick`, per second. Returns how it is turned now. */
        update(step: number, quick: number): number {
            const now = getBodyTurn(body);
            const around = turning.left + (facing ?? now) - now;
            facing = now;
            // The short way round.
            const left = Math.atan2(Math.sin(around), Math.cos(around));
            const held = Math.min(MOST, Math.max(-MOST, left));
            // As in `mover.ts`: by a spring that never swings past it, whatever the length of a frame.
            const pull = speed + quick * held;
            const kept = Math.exp(-quick * step);
            turning.left = (held + pull * step) * kept;
            speed = (speed - quick * pull * step) * kept;
            return now + turning.left;
        },
    };
    return turning;
}
