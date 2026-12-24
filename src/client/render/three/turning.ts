import type * as THREE from 'three/webgpu';
import { getBodyTurn } from './tippedBodies.ts';

/** Nobody is shown with their back to where they face. */
const MOST = 2.6;
/** How far each part turns from the one below it, at most, in radians. */
const MOST_TWIST = 0.9;
/** Standing, the hips and the feet stay as they are for a turn of less than this, about 20 degrees. */
const FREE = 0.35;
/** Close enough to stand still again. */
const ARRIVED = 0.015;
/** How much of such a turn the chest leaves to the head. */
const LEFT_TO_HEAD = 0.4;
/** How quickly each part turns while they stand, compared to the chest: the head goes first, the hips last. */
const QUICK = { head: 1.6, hips: 0.6 };

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const hold = (angle: number, middle: number, most: number) =>
    Math.min(middle + most, Math.max(middle - most, angle));

/** One part on its way: how far it still has to go, as `rotation.y`, and how fast it does. */
interface Part {
    left: number;
    speed: number;
}
/** As in `mover.ts`: by a spring that never swings past it, whatever the length of a frame. */
function turnPart(part: Part, goal: number, quick: number, step: number): void {
    const away = part.left - goal;
    const pull = part.speed + quick * away;
    const kept = Math.exp(-quick * step);
    part.left = goal + (away + pull * step) * kept;
    part.speed = (part.speed - quick * pull * step) * kept;
}

/**
 * Has a body turn to where it faces rather than being turned at once: the head first, then the chest, and the
 * hips last. For a small turn, someone who stands leaves their hips and feet where they are.
 */
export function createTurning(body: THREE.Object3D) {
    let facing: number | undefined;
    const [hips, chest, head] = [0, 1, 2].map((): Part => ({ left: 0, speed: 0 })) as [
        Part,
        Part,
        Part,
    ];
    let isTurning = false;
    return {
        /** How far the hips still have to go, as `rotation.y`, for a group that everything else is in. */
        get left() {
            return hips.left;
        },
        /** How far the chest is turned from the hips, for the spine to share. */
        get twist() {
            return chest.left - hips.left;
        },
        /** How far the head is turned from the chest. */
        get look() {
            return head.left - chest.left;
        },
        /** How far the hips are about to turn, as `rotation.y`, so that the feet can go ahead. */
        get coming() {
            return isTurning ? hips.left : 0;
        },
        /** Whether the hips are on their way. */
        get isTurning() {
            return isTurning;
        },
        /**
         * Moves on by a frame, the faster the more `quick`, per second. Returns how the hips are turned now.
         * `isStanding` is whether nothing but the turn moves them, neither their legs nor a skill.
         */
        update(step: number, quick: number, isStanding: boolean): number {
            const now = getBodyTurn(body);
            const turned = (facing ?? now) - now;
            facing = now;
            // The short way round, and the same way for all of them.
            const before = hips.left;
            hips.left = hold(wrap(before + turned), 0, MOST);
            for (const part of [chest, head]) part.left += hips.left - before;
            if (!isStanding || Math.abs(hips.left) > FREE) isTurning = true;
            else if (Math.abs(hips.left) < ARRIVED) isTurning = false;
            if (isTurning) turnPart(hips, 0, quick * (isStanding ? QUICK.hips : 1), step);
            else hips.speed = 0;
            turnPart(chest, isTurning ? 0 : hips.left * LEFT_TO_HEAD, quick, step);
            turnPart(head, 0, quick * QUICK.head, step);
            chest.left = hold(chest.left, hips.left, MOST_TWIST);
            head.left = hold(head.left, chest.left, MOST_TWIST);
            return now + hips.left;
        },
    };
}
