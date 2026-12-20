import type { SkillContext } from './abilities.ts';
import type { Ground } from './ground.ts';
import type { ObjectDef, PlacedObject } from './objects.ts';
import type { RiftDef } from './rift.ts';
import type { Actor, ActorInput, World } from './world.ts';

/**
 * The shapes of content the simulation needs. The values live in `src/content`. Definitions may
 * contain code, but anything that changes during play belongs in `World`, as plain data.
 */
export interface Content {
  /** Where players start. */
  room: RoomDef;
  actors: Readonly<Record<string, ActorDef>>;
  skills: Readonly<Record<string, SkillDef>>;
  spawner?: SpawnerDef;
  objects?: Readonly<Record<string, ObjectDef>>;
  rift?: RiftDef;
}

/** A rectangular room centred on the origin, in world units. */
export interface RoomDef {
  width: number;
  height: number;
  objects?: readonly PlacedObject[];
}

export type Team = 'players' | 'monsters';

export interface ActorDef {
  team: Team;
  radius: number;
  /** Units per second. */
  moveSpeed: number;
  /** Units per second squared. Also used for stopping and turning. */
  acceleration: number;
  maxHealth: number;
  /** Keys into `Content.skills`. Input refers to them by position in this list. */
  skills: readonly string[];
  /** Key into `Content.skills`, for the skill that returns to the town. It has its own key. */
  recall?: string;
  /** How close a player must come to wake it, if it starts out asleep. */
  wakeDistance?: number;
  /** Important enough to show its name and health to everyone nearby. */
  title?: string;
  /** Seconds until it returns after dying. Without this, it is removed instead. */
  respawnTime?: number;
  /** Pushes apart from others that also do this, so groups don't stack up on one spot. */
  spreads?: boolean;
  /** Decides what to do when no input is given. */
  think?: (world: World, content: Content, actor: Actor, ground: Ground) => ActorInput | undefined;
}

export interface SkillDef {
  /** Seconds before it takes effect. The user can't turn during this, so it can be dodged. */
  windup: number;
  /** Seconds after it takes effect before the user can act again. */
  recovery: number;
  /** Multiplies the user's move speed for the whole skill. */
  moveFactor: number;
  area: SkillArea;
  /** Moving or being hit during the wind-up stops it. */
  interruptible?: boolean;
  /** What it does, once the wind-up ends. May be async to act over time. */
  execute: (context: SkillContext) => void | Promise<void>;
  /** Keeps `execute` going if the user dies. Otherwise it stops at whatever it is awaiting. */
  outlivesUser?: boolean;
}

/** A slice of a circle in front of the user. */
export interface SkillArea {
  range: number;
  /** The full angle of the slice, in radians. */
  arc: number;
}

/** Keeps adding one kind of actor along the room's edges. */
export interface SpawnerDef {
  kind: string;
  /** Seconds between spawns. */
  interval: number;
  /** How many may be alive at once. */
  limit: number;
  /** Never spawns closer than this to a player, if the room allows it. */
  minDistance: number;
}

export function actorDef(content: Content, kind: string): ActorDef {
  const def = content.actors[kind];
  if (!def) throw new Error(`Unknown actor kind: ${kind}`);
  return def;
}

export function skillDef(content: Content, skill: string): SkillDef {
  const def = content.skills[skill];
  if (!def) throw new Error(`Unknown skill: ${skill}`);
  return def;
}
