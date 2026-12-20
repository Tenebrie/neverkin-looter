import type { Content } from './content.ts';
import { actorDef } from './content.ts';
import { moveActor } from './movement.ts';

/** A point on the ground. +x is screen right, +y is towards the camera. */
export interface Vec2 {
  x: number;
  y: number;
}

/** Plain data, so the world can be copied, compared and sent over the network. */
export interface World {
  tick: number;
  nextId: number;
  actors: Actor[];
}

export interface Actor {
  id: number;
  /** Key into `Content.actors`. */
  kind: string;
  position: Vec2;
  velocity: Vec2;
  /** Radians. 0 faces +x, and the angle grows towards +y. */
  facing: number;
}

/** What one actor wants to do this tick. Players and AI both act through this. */
export interface ActorInput {
  /** Desired direction. Lengths above 1 are treated as 1. */
  move: Vec2;
  /** The ground position being aimed at. */
  aim: Vec2;
}

export function createWorld(): World {
  return { tick: 0, nextId: 1, actors: [] };
}

export function spawnActor(world: World, kind: string, position: Vec2): Actor {
  const actor: Actor = {
    id: world.nextId++,
    kind,
    position: { ...position },
    velocity: { x: 0, y: 0 },
    facing: Math.PI / 2,
  };
  world.actors.push(actor);
  return actor;
}

/** Advances the world by one tick. Actors without input come to a stop. */
export function step(
  world: World,
  content: Content,
  inputs: ReadonlyMap<number, ActorInput>,
): void {
  world.tick++;
  for (const actor of world.actors) {
    moveActor(actor, inputs.get(actor.id), actorDef(content, actor.kind), content.room);
  }
}
