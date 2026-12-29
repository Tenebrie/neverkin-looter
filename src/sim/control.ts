import { updatePace } from './affixes.ts';
import { getTrackingSpeed } from './aiming.ts';
import { getMoveFactor, getSkillSpeed, getWalkPace, isStunned } from './actorStats.ts';
import { isReeling, passReel } from './setBacks.ts';
import { giveBuff, updateBuffs } from './buffs.ts';
import { TICK_RATE } from './config.ts';
import { letGo } from './carrying.ts';
import type { ActorDef, Content, DashDef, SkillDef } from './content.ts';
import { getActorDef, getSkillDef, isPlayer } from './content.ts';
import type { Ground } from './ground.ts';
import { asHeard, hearNews } from './heardBuffs.ts';
import { getHeavyTurn, turnHeavily } from './heavyTurns.ts';
import { findLanding } from './landing.ts';
import {
    aimActor,
    bendHeading,
    dashActor,
    dragActor,
    flyActor,
    moveActor,
    getRunOutBraking,
    RUN_OUT_TICKS,
    runOut,
    toHeading,
    turnActor,
} from './movement.ts';
import type { Action, OnExecute } from './skills.ts';
import { getCarriesNow, goesSideways, interrupt, listHandAttacks, updateAction } from './skills.ts';
import { getAreaNow } from './stats.ts';
import { takeStrikeStep } from './strikeSteps.ts';
import { getTurn } from './weaponTurns.ts';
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
    if (wanted?.heard !== undefined) hearNews(actor, wanted.heard);
    const { x, y } = actor.position;
    const { facing } = actor;
    // Riders go nowhere by themselves, nor does whoever is carried. Sitting still, they are stationary.
    const isTaken = actor.ridesOn !== undefined || actor.carriedBy !== undefined;
    const input = wanted && isTaken ? { ...wanted, move: { x: 0, y: 0 } } : wanted;
    const isOnFoot = act(actor, input, content, ground, onExecute);
    updateSpin(content, actor, facing);
    if (actor.inventory)
        updatePace(content, actor, Math.hypot(actor.position.x - x, actor.position.y - y) > MOVED);
    // Last, as someone who only steps into their blows is stationary.
    if (isOnFoot && isPlayer(content, actor)) takeStrikeStep(content, actor, input, ground);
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

/** Settles where a leap that has just begun comes down. */
function planLeap(
    content: Content,
    { position, facing }: Actor,
    action: Action,
    { radius }: ActorDef,
    ground: Ground,
): void {
    const { carries } = getSkillDef(content, action.skill);
    if (carries?.by !== 'leap') return;
    const { distance } = carries;
    action.aim = findLanding(ground, position, action.heading ?? facing, distance, radius);
    const [x, y] = [action.aim.x - position.x, action.aim.y - position.y];
    if (Math.hypot(x, y) > 0.01) action.heading = toHeading(Math.atan2(y, x));
}

/** Leaves them no faster than they walk. */
function slowToWalk(content: Content, actor: Actor, { moveSpeed }: ActorDef): void {
    const { x, y } = actor.velocity;
    const kept = Math.min(
        1,
        (moveSpeed * getMoveFactor(content, actor, 'heard')) / Math.max(1e-6, Math.hypot(x, y)),
    );
    actor.velocity = { x: x * kept, y: y * kept };
}

/** Whether they dodge by dashing, which ends where it says, rather than sliding on as a charge does. */
function isDodgeDash(content: Content, { skill }: Action): boolean {
    const { carries, dodges } = getSkillDef(content, skill);
    return carries?.by === 'dash' && dodges !== undefined;
}

/**
 * Which moment of a dash this tick is best told by, in seconds, and the share of the tick that it takes. The moment in the
 * middle is closest to its average. A step begins and ends within a tick, so that it is always as long.
 */
function getDashPart(
    { step }: DashDef,
    { windup }: SkillDef,
    { elapsed }: Action,
    pace: number,
): { from: number; share: number } {
    const now = elapsed / TICK_RATE - windup;
    const long = pace / TICK_RATE;
    if (!step) return { from: Math.max(0, now - long / 2), share: 1 };
    const [begins, ends] = [Math.max(0, now - long), Math.min(step.seconds, now)];
    return { from: Math.max(0, (begins + ends) / 2), share: Math.max(0, ends - begins) / long };
}

/** How many times as long as usual the lane of a step is right now, by the attack of whichever hand takes it. */
function getLonger(content: Content, actor: Actor, carries: DashDef): number {
    const { action } = actor;
    if (!action) return 1;
    const attack = listHandAttacks(content, actor, action.skill, getTurn(actor, action)).find(
        ({ skill }) => getSkillDef(content, skill).carries === carries,
    );
    if (!attack) return 1;
    const { area } = getSkillDef(content, attack.skill);
    // As far as their client foresees it, like their pace.
    return getAreaNow(content, asHeard(actor), attack.skill, attack.turn).range / area.range;
}

/** Less than this in a turn isn't moving, in world units. */
const MOVED = 1e-4;

/** Everything but the step into a blow. Returns whether they went by their own feet, rather than being taken along. */
function act(
    actor: Actor,
    wanted: ActorInput | undefined,
    content: Content,
    ground: Ground,
    onExecute: OnExecute,
): boolean {
    updateBuffs(content, actor);
    const input = isStunned(content, actor) || isReeling(actor) ? undefined : wanted;
    passReel(content, actor, ground.handling?.setBack);
    if (input && (input.move.x !== 0 || input.move.y !== 0)) interrupt(content, actor);
    const def = getActorDef(content, actor);
    const { facing } = actor;
    const current = actor.action && getSkillDef(content, actor.action.skill);
    const isWindingUp = actor.action !== null && !actor.action.executed;
    // Those that turn slowly are also bound to their skill until it is over, so stepping behind one
    // buys a moment. Unless they walk on meanwhile, or else they would slide.
    const isBound =
        (getCarriesNow(content, actor) !== undefined && current && !goesSideways(current)) ||
        (def.turnSpeed !== undefined && current?.moveFactor === 0);
    // Except for what they do all around them on the way, or else they would walk backwards.
    const isOnTheWay =
        def.turnSpeed !== undefined && current?.hitsAllAround === true && current.moveFactor > 0;
    const canTurn = isOnTheWay || (isWindingUp ? current?.followsAim : !actor.action || !isBound);
    const heavy = getHeavyTurn(def);
    const turn = (aim: Vec2) =>
        typeof def.turnSpeed === 'number'
            ? turnActor(actor, aim, def.turnSpeed)
            : aimActor(actor, aim);
    const tracking = getTrackingSpeed(content, actor);
    if (heavy) {
        // While it can't turn, only its own weight takes it round any further. What holds it still does so at once.
        const isTurning = tracking !== undefined || canTurn;
        if (tracking === 0 || isStunned(content, actor)) delete actor.turnRate;
        else turnHeavily(actor, isTurning ? input?.aim : undefined, heavy, tracking);
    } else if (tracking !== undefined) {
        // It only turns. The spot that it was aimed at stays.
        if (input) turnActor(actor, input.aim, tracking);
    } else if (input && canTurn && turn(input.aim) && isWindingUp && actor.action) {
        actor.action.aim = { ...input.aim };
        if (input.ally === undefined) delete actor.action.ally;
        else actor.action.ally = input.ally;
    }
    const before = actor.action;
    updateAction(content, actor, input, onExecute);
    if (before?.executed && actor.action !== before && isDodgeDash(content, before))
        slowToWalk(content, actor, def);
    // Their mount takes them along, see `followMount`.
    if (actor.ridesOn !== undefined) return false;
    // Whatever takes its user somewhere gets them out. Until then they go where they are carried.
    const carries = getCarriesNow(content, actor);
    if (carries) letGo(actor);
    if (actor.carriedBy !== undefined) return false;
    if (actor.action && actor.action !== before)
        planLeap(content, actor, actor.action, def, ground);

    if (actor.drag || carries) delete actor.runOut;
    if (actor.drag) {
        dragActor(actor, actor.drag, def, ground);
        return false;
    }
    const skill = actor.action && getSkillDef(content, actor.action.skill);
    if (actor.action && skill && carries?.by === 'return') {
        const { aim, elapsed } = actor.action;
        const [dx, dy] = [aim.x - actor.position.x, aim.y - actor.position.y];
        const pace = getSkillSpeed(content, actor, 'heard', actor.action.skill);
        const end = (skill.windup + skill.recovery) * TICK_RATE;
        /** The turns that are left, with this one. */
        const left = Math.max(1, Math.floor((end - elapsed) / pace + 1));
        const speed = (Math.hypot(dx, dy) * TICK_RATE) / left;
        dashActor(actor, { heading: Math.atan2(dy, dx), speed }, def, ground);
        // There, and not a step further.
        if (left === 1) actor.velocity = { x: 0, y: 0 };
    } else if (actor.action && skill && carries?.by === 'leap') {
        const { aim, elapsed } = actor.action;
        const pace = getSkillSpeed(content, actor, 'heard', actor.action.skill);
        const ticks = skill.recovery * TICK_RATE;
        const since = elapsed - skill.windup * TICK_RATE;
        const before = Math.min(1, Math.max(0, since - pace) / ticks);
        // The turn after which it is over is the one that lands.
        const after = Math.min(1, (since + pace) / ticks) < 1 ? since / ticks : 1;
        const part = before < 1 ? (after - before) / (1 - before) : 1;
        const { x, y } = actor.position;
        const flown = actor.velocity;
        flyActor(actor, { x: (aim.x - x) * part, y: (aim.y - y) * part });
        if (after < 1) return false;
        // The last turn may be a short one, and they come down as fast as they flew.
        if (before > 0) actor.velocity = flown;
        actor.runOut = RUN_OUT_TICKS;
        ground.confine(actor, def.radius);
    } else if (actor.action && skill && carries?.by === 'dash') {
        // The speed in the middle of this tick is closest to its average.
        const pace = getSkillSpeed(content, actor, 'heard', actor.action.skill);
        const { from, share } = getDashPart(carries, skill, actor.action, pace);
        const { slowed = 1 } = actor.action;
        const longer = carries.step ? getLonger(content, actor, carries) : 1;
        const speed = slowed * longer * pace * share * carries.speed(from, skill.values ?? {});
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
        const handling = isPlayer(content, actor) ? ground.handling : undefined;
        const speed = getWalkPace(content, actor, 'heard', handling);
        if (actor.runOut !== undefined && !runOut(actor, input?.move)) delete actor.runOut;
        const braking = actor.runOut === undefined ? {} : { braking: getRunOutBraking(actor) };
        moveActor(actor, input?.move, def, ground, speed, { ...handling, ...braking });
        return true;
    }
    return false;
}
