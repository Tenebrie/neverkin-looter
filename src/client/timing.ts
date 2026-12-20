import type { Vec2 } from '../sim/world.ts';

export { createFixedStep } from '../sim/fixedStep.ts';

/** How far something has come that takes this many ticks. From 0, and 1 or more once it is over. */
export const getProgress = (startedAt: number, ticks: number, time: number): number =>
    Math.max(0, (time - startedAt) / ticks);

export interface Pose {
    id: number;
    position: Vec2;
    facing: number;
}

/** Nobody moves this far between two moments, so it must have been a teleport. */
const TELEPORT_DISTANCE = 10;

/** Blends two moments, so motion is smooth on displays faster than the simulation. */
export function interpolate<T extends Pose>(
    from: readonly Pose[],
    to: readonly T[],
    amount: number,
): T[] {
    const previous = new Map(from.map((pose) => [pose.id, pose]));
    return to.map((pose) => {
        const start = previous.get(pose.id);
        if (!start) return pose;
        const x = pose.position.x - start.position.x;
        const y = pose.position.y - start.position.y;
        if (Math.hypot(x, y) > TELEPORT_DISTANCE) return pose;
        const turn = pose.facing - start.facing;
        return {
            ...pose,
            position: {
                x: start.position.x + x * amount,
                y: start.position.y + y * amount,
            },
            // atan2 wraps the turn into -PI..PI, so it always goes the short way round.
            facing: start.facing + Math.atan2(Math.sin(turn), Math.cos(turn)) * amount,
        };
    });
}
