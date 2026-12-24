import * as THREE from 'three/webgpu';
import type { Vec2 } from '../../../sim/world.ts';

// Bodies that dash one way while they look another: which way they go, as far as the picture shows it,
// and how they tip over that way.

/** Less than this between two pictures says nothing about the way, in world units. */
const MOVED = 0.004;
/** Further than any dash gets between two pictures. They were put somewhere else. */
const ELSEWHERE = 3;

const followed = new WeakMap<THREE.Object3D, { at: Vec2; heading?: number }>();
/** How far around those bodies are turned that are tipped over, as their rotation no longer says it. */
const turns = new WeakMap<THREE.Object3D, number>();

/**
 * Which way a body goes, by how it moved since the last picture, or where it faces until it moves. Only
 * while it dashes, but to be called for every picture. Going by the picture works for everyone's dash,
 * as others don't hear which way it was meant to go.
 */
export function followHeading(
    body: THREE.Object3D,
    { x, y }: Vec2,
    facing: number,
    isDashing: boolean,
): number {
    const last = followed.get(body);
    const [dx, dy] = last ? [x - last.at.x, y - last.at.y] : [0, 0];
    const moved = Math.hypot(dx, dy);
    const heading =
        moved > MOVED && moved < ELSEWHERE ? Math.atan2(dy, dx) : isDashing && last?.heading;
    const isKnown = isDashing && typeof heading === 'number';
    followed.set(body, { at: { x, y }, ...(isKnown && { heading }) });
    return isKnown ? heading : facing;
}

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
