import type { Content } from './content.ts';
import { actorDef, skillDef } from './content.ts';
import { opponents } from './skills.ts';
import type { Actor, ActorInput, World } from './world.ts';

/** Start attacking a little inside full range, so a target stepping back is still hit. */
const COMFORTABLE_RANGE = 0.8;

/** Walks to the nearest opponent and uses the first skill once in range. */
export function chase(world: World, content: Content, actor: Actor): ActorInput | undefined {
  let target: Actor | undefined;
  let distance = Infinity;
  for (const other of opponents(world, content, actor)) {
    const otherDistance = Math.hypot(
      other.position.x - actor.position.x,
      other.position.y - actor.position.y,
    );
    if (otherDistance >= distance) continue;
    target = other;
    distance = otherDistance;
  }
  if (!target) return undefined;

  const aim = { ...target.position };
  const skill = actorDef(content, actor.kind).skills[0];
  if (skill !== undefined) {
    const reach = skillDef(content, skill).area.range + actorDef(content, target.kind).radius;
    if (distance <= reach * COMFORTABLE_RANGE) return { move: { x: 0, y: 0 }, aim, skill: 0 };
  }
  const scale = distance > 0 ? 1 / distance : 0;
  return {
    move: {
      x: (aim.x - actor.position.x) * scale,
      y: (aim.y - actor.position.y) * scale,
    },
    aim,
  };
}
