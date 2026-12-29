import type * as THREE from 'three/webgpu';
import { createSpring } from '../spring.ts';
import { getBodyTurn } from '../tippedBodies.ts';

/** Nobody turns faster than this, in radians per second. More means that they were put somewhere else. */
const FASTEST = 12;
/** How far the lower half stays behind at most, in radians, and how much of that it makes good per second. */
const LEGS = { most: 0.55, follows: 5 };
/** How far the head goes ahead for each radian per second, and at most. */
const HEAD = { times: 0.16, most: 0.5 };

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** How a heavy body turns, all of it as `rotation.y` seen from where it faces: more to its left if positive. */
export interface TurningWeight {
    /** How far the head and the shoulders are ahead. */
    lead: number;
    /** How far the legs and the hips are still behind. */
    legs: number;
    /** What hangs loose: how fast that is dragged round, in radians per second, and it swings on past where the body stops. */
    drag: number;
}

/**
 * Follows how a body turns, from where it faces each time, and tells what that does to its parts: the head goes first, then
 * the chest, which is where the body faces, and the legs come after it.
 */
export function followTurning(body: THREE.Object3D): (step: number) => TurningWeight {
    let before: number | undefined;
    const lead = createSpring(2.6, 1);
    const loose = createSpring(1.5, 0.35, 6);
    const now: TurningWeight = { lead: 0, legs: 0, drag: 0 };
    return (step) => {
        const facing = getBodyTurn(body);
        const turned = wrap(facing - (before ?? facing));
        before = facing;
        if (step <= 0) return now;
        const isTurning = Math.abs(turned) < FASTEST * step;
        const speed = isTurning ? turned / step : 0;
        const goal = Math.max(-HEAD.most, Math.min(HEAD.most, speed * HEAD.times));
        now.lead = lead.update(goal, 0, step);
        now.drag = loose.update(speed, 0, step);
        const left = (now.legs - (isTurning ? turned : 0)) * Math.exp(-step * LEGS.follows);
        now.legs = Math.max(-LEGS.most, Math.min(LEGS.most, left));
        return now;
    };
}
