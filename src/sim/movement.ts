import { SECONDS_PER_TICK } from './config.ts';
import type { ActorDef, RoomDef } from './content.ts';
import type { Actor, ActorInput } from './world.ts';

/** Moves one actor by one tick. Separate from `step` so clients can predict their own player. */
export function moveActor(
  actor: Actor,
  input: ActorInput | undefined,
  def: ActorDef,
  room: RoomDef,
): void {
  const { position, velocity } = actor;

  const moveX = input?.move.x ?? 0;
  const moveY = input?.move.y ?? 0;
  const speed = def.moveSpeed / Math.max(1, Math.hypot(moveX, moveY));
  const changeX = moveX * speed - velocity.x;
  const changeY = moveY * speed - velocity.y;
  const change = Math.hypot(changeX, changeY);
  const maxChange = def.acceleration * SECONDS_PER_TICK;
  const applied = change > maxChange ? maxChange / change : 1;
  velocity.x += changeX * applied;
  velocity.y += changeY * applied;

  position.x += velocity.x * SECONDS_PER_TICK;
  position.y += velocity.y * SECONDS_PER_TICK;

  const limitX = room.width / 2 - def.radius;
  const limitY = room.height / 2 - def.radius;
  if (Math.abs(position.x) > limitX) {
    position.x = Math.sign(position.x) * limitX;
    velocity.x = 0;
  }
  if (Math.abs(position.y) > limitY) {
    position.y = Math.sign(position.y) * limitY;
    velocity.y = 0;
  }

  if (input) {
    const aimX = input.aim.x - position.x;
    const aimY = input.aim.y - position.y;
    // Aiming at your own feet has no direction, so keep the current one.
    if (Math.hypot(aimX, aimY) > 0.01) actor.facing = Math.atan2(aimY, aimX);
  }
}
