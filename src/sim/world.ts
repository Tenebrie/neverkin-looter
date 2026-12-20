import type { Content } from './content.ts';
import { actorDef, skillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { aimActor, moveActor, spreadActors } from './movement.ts';
import type { Rng } from './rng.ts';
import { createRng } from './rng.ts';
import type { Action } from './skills.ts';
import { isWindingUp, updateAction } from './skills.ts';
import { updateSpawner } from './spawner.ts';

/** A point on the ground. +x is screen right, +y is towards the camera. */
export interface Vec2 {
  x: number;
  y: number;
}

/** Plain data, so the world can be copied, compared and sent over the network. */
export interface World {
  tick: number;
  nextId: number;
  rng: Rng;
  /** Ticks until the spawner may act again. */
  spawnIn: number;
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
  /** 0 means dead. */
  health: number;
  /** Ticks until a dead actor returns. */
  respawnIn: number;
  /** The skill in use, if any. */
  action: Action | null;
}

/** What one actor wants to do this tick. Players and AI both act through this. */
export interface ActorInput {
  /** Desired direction. Lengths above 1 are treated as 1. */
  move: Vec2;
  /** The ground position being aimed at. */
  aim: Vec2;
  /** The skill to use, as a position in `ActorDef.skills`. */
  skill?: number;
}

export function createWorld(seed = 0): World {
  return { tick: 0, nextId: 1, rng: createRng(seed), spawnIn: 0, actors: [] };
}

export function spawnActor(world: World, content: Content, kind: string, position: Vec2): Actor {
  const actor: Actor = {
    id: world.nextId++,
    kind,
    position: { ...position },
    velocity: { x: 0, y: 0 },
    facing: Math.PI / 2,
    health: actorDef(content, kind).maxHealth,
    respawnIn: 0,
    action: null,
  };
  world.actors.push(actor);
  return actor;
}

/** Advances the world by one tick. Actors without input or AI come to a stop. */
export function step(
  world: World,
  content: Content,
  inputs: ReadonlyMap<number, ActorInput>,
): SimEvent[] {
  const events: SimEvent[] = [];
  world.tick++;
  updateSpawner(world, content);

  for (const actor of world.actors) {
    const def = actorDef(content, actor.kind);
    if (actor.health <= 0) {
      if (def.respawnTime !== undefined && --actor.respawnIn <= 0) {
        actor.health = def.maxHealth;
        actor.position = { x: 0, y: 0 };
      }
      continue;
    }

    const input = inputs.get(actor.id) ?? def.think?.(world, content, actor);
    if (input && !isWindingUp(actor, content)) aimActor(actor, input.aim);
    updateAction(world, content, actor, input?.skill, events);
    const speed = actor.action ? skillDef(content, actor.action.skill).moveFactor : 1;
    moveActor(actor, input?.move, def, content.room, speed);
  }

  spreadActors(world, content);
  world.actors = world.actors.filter(
    ({ kind, health }) => health > 0 || actorDef(content, kind).respawnTime !== undefined,
  );
  return events;
}
