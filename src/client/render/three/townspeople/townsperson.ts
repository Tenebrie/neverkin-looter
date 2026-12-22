import type * as THREE from 'three/webgpu';
import type { Gesture } from '../personModel.ts';
import type { PersonLook } from '../personShapes.ts';

/** What someone does while they stand at their place. */
export interface Idle {
    /**
     * Sets where the hands go, in metres from the hips: x is ahead, y up, and z to their right.
     * Shoulders are at y 0.5, and an arm reaches 0.57. Also how far the chest turns, and how far the
     * head bows over the work: it comes up by itself for whoever is close.
     */
    now: Gesture;
    /** From 0, busy, to 1, when our character is close and has their attention. */
    attention: number;
    /** What they hold follows the hands. It can be turned here. */
    hands: Readonly<Record<'left' | 'right', THREE.Object3D>>;
}

/** Someone who lives in the town: how they look, what they hold, and what they do all day. */
export interface Townsperson {
    look: PersonLook;
    /** Painted shapes, with the hand at 0. */
    held?: Partial<Record<'left' | 'right', THREE.BufferGeometry>>;
    idle: (idle: Idle) => void;
    /** How far above the deck they stand, in metres, such as on a higher floor or a crate. */
    raised?: number;
}

/** From one place for a hand to another. */
export const moveTo = (
    hand: THREE.Vector3,
    [x, y, z]: readonly [x: number, y: number, z: number],
    part = 1,
): void => {
    hand.set(
        hand.x + (x - hand.x) * part,
        hand.y + (y - hand.y) * part,
        hand.z + (z - hand.z) * part,
    );
};
