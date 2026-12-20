import { SECONDS_PER_TICK } from './config.ts';
import type { ActorDef, Content, RoomDef } from './content.ts';
import { actorDef } from './content.ts';
import type { Actor, Vec2, World } from './world.ts';

export function aimActor(actor: Actor, aim: Vec2): void {
  const x = aim.x - actor.position.x;
  const y = aim.y - actor.position.y;
  // Aiming at your own feet has no direction, so keep the current one.
  if (Math.hypot(x, y) > 0.01) actor.facing = Math.atan2(y, x);
}

/** Moves one actor by one tick. Separate from `step` so clients can predict their own player. */
export function moveActor(
  actor: Actor,
  move: Vec2 | undefined,
  def: ActorDef,
  room: RoomDef,
  speedFactor = 1,
): void {
  const { position, velocity } = actor;

  const moveX = move?.x ?? 0;
  const moveY = move?.y ?? 0;
  const speed = (def.moveSpeed * speedFactor) / Math.max(1, Math.hypot(moveX, moveY));
  const changeX = moveX * speed - velocity.x;
  const changeY = moveY * speed - velocity.y;
  const change = Math.hypot(changeX, changeY);
  const maxChange = def.acceleration * SECONDS_PER_TICK;
  const applied = change > maxChange ? maxChange / change : 1;
  velocity.x += changeX * applied;
  velocity.y += changeY * applied;

  position.x += velocity.x * SECONDS_PER_TICK;
  position.y += velocity.y * SECONDS_PER_TICK;
  keepInRoom(actor, def, room);
}

function keepInRoom({ position, velocity }: Actor, def: ActorDef, room: RoomDef): void {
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
}

/** Pushes overlapping actors apart, for those whose definition asks for it. */
export function spreadActors(world: World, content: Content): void {
  const crowd = world.actors
    .map((actor) => ({ actor, def: actorDef(content, actor.kind) }))
    .filter(({ actor, def }) => def.spreads && actor.health > 0);

  for (const [index, a] of crowd.entries()) {
    for (const b of crowd.slice(index + 1)) {
      const x = b.actor.position.x - a.actor.position.x;
      const y = b.actor.position.y - a.actor.position.y;
      const distance = Math.hypot(x, y);
      const overlap = a.def.radius + b.def.radius - distance;
      if (overlap <= 0) continue;
      // Actors on exactly the same spot have no direction to part in, so pick one.
      const pushX = (distance > 0 ? x / distance : 1) * (overlap / 2);
      const pushY = (distance > 0 ? y / distance : 0) * (overlap / 2);
      a.actor.position.x -= pushX;
      a.actor.position.y -= pushY;
      b.actor.position.x += pushX;
      b.actor.position.y += pushY;
    }
  }
  for (const { actor, def } of crowd) keepInRoom(actor, def, content.room);
}
