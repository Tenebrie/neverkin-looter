import type { Vec2 } from '../sim/world.ts';

export { createFixedStep } from '../sim/fixed-step.ts';

export interface Pose {
  id: number;
  position: Vec2;
  facing: number;
}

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
    const turn = pose.facing - start.facing;
    return {
      ...pose,
      position: {
        x: start.position.x + (pose.position.x - start.position.x) * amount,
        y: start.position.y + (pose.position.y - start.position.y) * amount,
      },
      // atan2 wraps the turn into -PI..PI, so it always goes the short way round.
      facing: start.facing + Math.atan2(Math.sin(turn), Math.cos(turn)) * amount,
    };
  });
}
