import type { Content } from './content.ts';
import { actorDef, skillDef } from './content.ts';
import { aimActor, moveActor } from './movement.ts';
import type { OnExecute } from './skills.ts';
import { updateAction } from './skills.ts';
import type { Actor, ActorInput } from './world.ts';

/**
 * Lets one living actor act for one tick. It only touches that actor, so clients can also use it
 * to predict their own player. `onExecute` is called if a skill takes effect.
 */
export function controlActor(
  actor: Actor,
  input: ActorInput | undefined,
  content: Content,
  onExecute: OnExecute,
): void {
  const isWindingUp = actor.action !== null && !actor.action.executed;
  if (input && !isWindingUp) aimActor(actor, input.aim);
  updateAction(content, actor, input, onExecute);
  const speed = actor.action ? skillDef(content, actor.action.skill).moveFactor : 1;
  moveActor(actor, input?.move, actorDef(content, actor.kind), content.room, speed);
}
