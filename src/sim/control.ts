import type { Content } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { Ground } from './ground.ts';
import { aimActor, moveActor } from './movement.ts';
import type { OnExecute } from './skills.ts';
import { interrupt, updateAction } from './skills.ts';
import type { Actor, ActorInput } from './world.ts';

/**
 * Lets one living actor act for one tick. It only touches that actor, so clients can also use it
 * to predict their own player. `onExecute` is called if a skill takes effect.
 */
export function controlActor(
    actor: Actor,
    input: ActorInput | undefined,
    content: Content,
    ground: Ground,
    onExecute: OnExecute,
): void {
    if (input && (input.move.x !== 0 || input.move.y !== 0)) interrupt(content, actor);
    const isWindingUp = actor.action !== null && !actor.action.executed;
    if (input && !isWindingUp) aimActor(actor, input.aim);
    updateAction(content, actor, input, onExecute);
    const speed = actor.action ? getSkillDef(content, actor.action.skill).moveFactor : 1;
    moveActor(actor, input?.move, getActorDef(content, actor.kind), ground, speed);
}
