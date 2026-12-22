import { updatePace } from './affixes.ts';
import { getMoveFactor, getSkillSpeed, isStunned } from './actorStats.ts';
import { updateBuffs } from './buffs.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { Ground } from './ground.ts';
import { aimActor, dashActor, dragActor, moveActor, turnActor } from './movement.ts';
import type { OnExecute } from './skills.ts';
import { interrupt, updateAction } from './skills.ts';
import type { Actor, ActorInput, Vec2 } from './world.ts';

/**
 * Lets one living actor act for one tick. It only touches that actor, so clients can also use it
 * to predict their own player. `onExecute` is called if a skill takes effect.
 */
export function controlActor(
    actor: Actor,
    wanted: ActorInput | undefined,
    content: Content,
    ground: Ground,
    onExecute: OnExecute,
): void {
    const { x, y } = actor.position;
    act(actor, wanted, content, ground, onExecute);
    if (actor.inventory)
        updatePace(actor, Math.hypot(actor.position.x - x, actor.position.y - y) > MOVED);
}

/** Less than this in a turn isn't moving, in world units. */
const MOVED = 1e-4;

function act(
    actor: Actor,
    wanted: ActorInput | undefined,
    content: Content,
    ground: Ground,
    onExecute: OnExecute,
): void {
    updateBuffs(content, actor);
    const input = isStunned(content, actor) ? undefined : wanted;
    if (input && (input.move.x !== 0 || input.move.y !== 0)) interrupt(content, actor);
    const def = getActorDef(content, actor.kind);
    const current = actor.action && getSkillDef(content, actor.action.skill);
    const isWindingUp = actor.action !== null && !actor.action.executed;
    // Those that turn slowly are also bound to their skill until it is over, so stepping behind one
    // buys a moment.
    const isBound = current?.dash !== undefined || def.turnSpeed !== undefined;
    // Except for what they do all around them on the way, or else they would walk backwards.
    const isOnTheWay =
        def.turnSpeed !== undefined && current?.hitsAllAround === true && current.moveFactor > 0;
    const canTurn = isOnTheWay || (isWindingUp ? current?.followsAim : !actor.action || !isBound);
    const turn = (aim: Vec2) =>
        def.turnSpeed === undefined ? aimActor(actor, aim) : turnActor(actor, aim, def.turnSpeed);
    if (input && canTurn && turn(input.aim) && isWindingUp && actor.action)
        actor.action.aim = { ...input.aim };
    updateAction(content, actor, input, onExecute);

    if (actor.drag) {
        dragActor(actor, actor.drag, def, ground);
        return;
    }
    const skill = actor.action && getSkillDef(content, actor.action.skill);
    if (actor.action?.executed && skill?.dash) {
        // The speed in the middle of this tick is closest to its average.
        const pace = getSkillSpeed(content, actor, actor.action.skill);
        const seconds = (actor.action.elapsed - pace / 2) / TICK_RATE - skill.windup;
        const speed = pace * skill.dash(Math.max(0, seconds), skill.values ?? {});
        const { steering, steerBy } = skill;
        if (steerBy === 'aim' && input) turnActor(actor, input.aim, steering ?? 0);
        const move = steerBy === 'aim' ? undefined : input?.move;
        dashActor(actor, move, { speed, steering }, def, ground);
    } else {
        const speed = (skill?.moveFactor ?? 1) * getMoveFactor(content, actor);
        moveActor(actor, input?.move, def, ground, speed);
    }
}
