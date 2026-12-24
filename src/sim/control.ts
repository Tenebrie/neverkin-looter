import { updatePace } from './affixes.ts';
import { getMoveFactor, getSkillSpeed, isStunned } from './actorStats.ts';
import { giveBuff, updateBuffs } from './buffs.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { Ground } from './ground.ts';
import { aimActor, bendHeading, dashActor, dragActor, moveActor, turnActor } from './movement.ts';
import { fitSkillChoice } from './skillChoice.ts';
import type { OnExecute } from './skills.ts';
import { goesSideways, interrupt, updateAction } from './skills.ts';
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
    const { facing } = actor;
    act(actor, wanted, content, ground, onExecute);
    updateSpin(content, actor, facing);
    if (actor.inventory)
        updatePace(actor, Math.hypot(actor.position.x - x, actor.position.y - y) > MOVED);
}

/** What wears off in a second, in radians, so that only quick turning adds up. */
const SPIN_LOST = 1.1 * Math.PI * 2;
/** Turned this far on top of that, it is dizzy: 15 seconds at two rounds a second, or 7 at three. */
const DIZZY_AT = 13.5 * Math.PI * 2;

/** Adds up how far it turned, and makes it dizzy from too much of it. */
function updateSpin(content: Content, actor: Actor, before: number): void {
    const { dizzyFrom } = getActorDef(content, actor);
    if (dizzyFrom === undefined) return;
    const turned = Math.atan2(Math.sin(actor.facing - before), Math.cos(actor.facing - before));
    const spin = (actor.spin ?? 0) + turned;
    const left = Math.max(0, Math.abs(spin) - SPIN_LOST / TICK_RATE);
    if (left < DIZZY_AT) {
        actor.spin = Math.sign(spin) * left;
        return;
    }
    actor.spin = 0;
    giveBuff(content, actor, dizzyFrom, actor.id);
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
    if (wanted?.skillChoice)
        actor.chosenSkills = fitSkillChoice(content, actor, wanted.skillChoice);
    const input = isStunned(content, actor) ? undefined : wanted;
    if (input && (input.move.x !== 0 || input.move.y !== 0)) interrupt(content, actor);
    const def = getActorDef(content, actor);
    const { facing } = actor;
    const current = actor.action && getSkillDef(content, actor.action.skill);
    const isWindingUp = actor.action !== null && !actor.action.executed;
    // Those that turn slowly are also bound to their skill until it is over, so stepping behind one
    // buys a moment.
    const isBound =
        (current?.carries !== undefined && !goesSideways(current)) || def.turnSpeed !== undefined;
    // Except for what they do all around them on the way, or else they would walk backwards.
    const isOnTheWay =
        def.turnSpeed !== undefined && current?.hitsAllAround === true && current.moveFactor > 0;
    const canTurn = isOnTheWay || (isWindingUp ? current?.followsAim : !actor.action || !isBound);
    const turn = (aim: Vec2) =>
        def.turnSpeed === undefined ? aimActor(actor, aim) : turnActor(actor, aim, def.turnSpeed);
    if (input && canTurn && turn(input.aim) && isWindingUp && actor.action) {
        actor.action.aim = { ...input.aim };
        if (input.ally === undefined) delete actor.action.ally;
        else actor.action.ally = input.ally;
    }
    updateAction(content, actor, input, onExecute);

    if (actor.drag) {
        dragActor(actor, actor.drag, def, ground);
        return;
    }
    const skill = actor.action && getSkillDef(content, actor.action.skill);
    const carries = actor.action?.executed ? skill?.carries : undefined;
    if (actor.action && skill && carries?.by === 'return') {
        const { aim, elapsed } = actor.action;
        const [dx, dy] = [aim.x - actor.position.x, aim.y - actor.position.y];
        const pace = getSkillSpeed(content, actor, actor.action.skill);
        const end = (skill.windup + skill.recovery) * TICK_RATE;
        /** The turns that are left, with this one. */
        const left = Math.max(1, Math.floor((end - elapsed) / pace + 1));
        const speed = (Math.hypot(dx, dy) * TICK_RATE) / left;
        dashActor(actor, { heading: Math.atan2(dy, dx), speed }, def, ground);
        // There, and not a step further.
        if (left === 1) actor.velocity = { x: 0, y: 0 };
    } else if (actor.action && skill && carries?.by === 'dash') {
        // The speed in the middle of this tick is closest to its average.
        const pace = getSkillSpeed(content, actor, actor.action.skill);
        const seconds = (actor.action.elapsed - pace / 2) / TICK_RATE - skill.windup;
        const speed = pace * carries.speed(Math.max(0, seconds), skill.values ?? {});
        const { steering } = carries;
        let heading = actor.facing;
        if (steering !== 'none' && steering.by === 'moving') {
            // Worlds from before dodges had a heading turned their user to it.
            heading = bendHeading(actor.action.heading ?? facing, input?.move, steering.speed);
            actor.action.heading = heading;
        } else if (steering !== 'none' && input) {
            turnActor(actor, input.aim, steering.speed);
            heading = actor.facing;
        }
        dashActor(actor, { heading, speed }, def, ground);
    } else {
        const speed = (skill?.moveFactor ?? 1) * getMoveFactor(content, actor);
        moveActor(actor, input?.move, def, ground, speed);
    }
}
