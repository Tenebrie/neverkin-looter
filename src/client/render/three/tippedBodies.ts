import * as THREE from 'three/webgpu';
import type { BodyShape } from './bodyShape.ts';
import type { RecoilView } from '../renderer.ts';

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

/** How far a body tips over that is thrown out of its pose, in radians, and the most that it ever does. */
const THROWN = { usual: 0.3, most: 0.55 };
const over = new THREE.Vector3();

/**
 * Knocks a body away and tips it over its feet, on top of how it stands, until it is placed again. What it falls towards
 * stays above the ground, which matters for whoever is longer than they are tall.
 */
export function knockBody(
    body: THREE.Object3D,
    { give, flinch, tremble }: RecoilView,
    { low, getReach }: Pick<BodyShape, 'low' | 'getReach'>,
    /** How much of its trembling shows. */
    trembles = 1,
): void {
    body.position.x += give.x + (tremble?.x ?? 0) * trembles;
    body.position.z += give.y + (tremble?.y ?? 0) * trembles;
    const thrown = Math.hypot(flinch.x, flinch.y);
    if (thrown < 0.001) return;
    const turn = getBodyTurn(body);
    turns.set(body, turn);
    over.set(flinch.y / thrown, 0, -flinch.x / thrown);
    const angle = Math.min(THROWN.most, thrown * THROWN.usual);
    body.quaternion.premultiply(tip.setFromAxisAngle(over, angle));
    const reach = getReach(low, Math.atan2(flinch.y, flinch.x) + turn) * body.scale.x;
    body.position.y += Math.sin(angle) * reach;
}

/** How far around a body is turned, also while it is tipped over. */
export const getBodyTurn = (body: THREE.Object3D): number => turns.get(body) ?? body.rotation.y;
