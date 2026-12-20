import { SECONDS_PER_TICK } from '../sim/config.ts';
import type { Actor } from '../sim/world.ts';
import type { ActorView } from './render/renderer.ts';

/** After a long pause, such as a hidden tab, skip ahead instead of catching up on everything. */
const MAX_CATCH_UP_SECONDS = 0.25;

/**
 * Runs `tick` at the simulation rate whatever the frame rate is. The returned function takes the
 * time since the last frame, and returns how far we are into the next tick, from 0 to 1.
 */
export function createFixedStep(tick: () => void): (elapsedSeconds: number) => number {
  let pending = 0;
  return (elapsedSeconds) => {
    pending = Math.min(pending + elapsedSeconds, MAX_CATCH_UP_SECONDS);
    while (pending >= SECONDS_PER_TICK) {
      pending -= SECONDS_PER_TICK;
      tick();
    }
    return pending / SECONDS_PER_TICK;
  };
}

export function toViews(actors: readonly Actor[]): ActorView[] {
  return actors.map(({ id, kind, position, facing }) => ({
    id,
    kind,
    position: { ...position },
    facing,
  }));
}

/** Blends two ticks, so motion is smooth on displays faster than the simulation. */
export function interpolate(
  from: readonly ActorView[],
  to: readonly ActorView[],
  amount: number,
): ActorView[] {
  const previous = new Map(from.map((view) => [view.id, view]));
  return to.map((view) => {
    const start = previous.get(view.id);
    if (!start) return view;
    const turn = view.facing - start.facing;
    return {
      ...view,
      position: {
        x: start.position.x + (view.position.x - start.position.x) * amount,
        y: start.position.y + (view.position.y - start.position.y) * amount,
      },
      // atan2 wraps the turn into -PI..PI, so it always goes the short way round.
      facing: start.facing + Math.atan2(Math.sin(turn), Math.cos(turn)) * amount,
    };
  });
}
