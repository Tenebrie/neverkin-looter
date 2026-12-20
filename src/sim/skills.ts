import { toTicks } from './config.ts';
import type { Content, SkillArea } from './content.ts';
import { actorDef, skillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import type { Actor, World } from './world.ts';

/** A skill in use. */
export interface Action {
  /** Key into `Content.skills`. */
  skill: string;
  /** Ticks since it began. */
  elapsed: number;
}

/** What skill code in content can see and do. */
export interface SkillContext {
  readonly user: Readonly<Actor>;
  /** Living opponents touching the skill's area. */
  targets(): Actor[];
  damage(target: Actor, amount: number): void;
}

/** How far the current wind-up has come, from 0 to 1. Undefined when not winding up. */
export function windupProgress(actor: Actor, content: Content): number | undefined {
  if (!actor.action) return undefined;
  const progress = actor.action.elapsed / toTicks(skillDef(content, actor.action.skill).windup);
  return progress < 1 ? progress : undefined;
}

export function isWindingUp(actor: Actor, content: Content): boolean {
  return windupProgress(actor, content) !== undefined;
}

/** Starts the requested skill if the actor is free, and advances the one in use. */
export function updateAction(
  world: World,
  content: Content,
  actor: Actor,
  slot: number | undefined,
  events: SimEvent[],
): void {
  if (!actor.action && slot !== undefined) {
    const skill = actorDef(content, actor.kind).skills[slot];
    if (skill !== undefined) actor.action = { skill, elapsed: 0 };
  }
  const { action } = actor;
  if (!action) return;

  const def = skillDef(content, action.skill);
  const windup = toTicks(def.windup);
  action.elapsed++;
  if (action.elapsed === windup) {
    events.push({
      type: 'skill',
      actor: actor.id,
      kind: actor.kind,
      skill: action.skill,
      position: { ...actor.position },
      facing: actor.facing,
    });
    def.release({
      user: actor,
      targets: () =>
        opponents(world, content, actor).filter((target) =>
          touchesArea(actor, def.area, target, actorDef(content, target.kind).radius),
        ),
      damage: (target, amount) => damageActor(content, target, amount, events),
    });
  }
  if (action.elapsed >= windup + toTicks(def.recovery)) actor.action = null;
}

/** Living actors on another team. */
export function opponents(world: World, content: Content, actor: Actor): Actor[] {
  const { team } = actorDef(content, actor.kind);
  return world.actors.filter(
    (other) => other.health > 0 && actorDef(content, other.kind).team !== team,
  );
}

function touchesArea(user: Actor, area: SkillArea, target: Actor, radius: number): boolean {
  const x = target.position.x - user.position.x;
  const y = target.position.y - user.position.y;
  const distance = Math.hypot(x, y);
  if (distance > area.range + radius) return false;
  if (distance <= radius) return true;
  const angle = Math.atan2(y, x) - user.facing;
  const offCentre = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  // Widen the slice by the target's apparent size, so grazing its body counts.
  return offCentre <= area.arc / 2 + Math.asin(radius / distance);
}

function damageActor(content: Content, target: Actor, amount: number, events: SimEvent[]): void {
  if (target.health <= 0) return;
  target.health = Math.max(0, target.health - amount);
  events.push({ type: 'hit', target: target.id, amount });
  if (target.health > 0) return;

  target.action = null;
  target.velocity = { x: 0, y: 0 };
  target.respawnIn = toTicks(actorDef(content, target.kind).respawnTime ?? 0);
  events.push({
    type: 'death',
    actor: target.id,
    kind: target.kind,
    position: { ...target.position },
  });
}
