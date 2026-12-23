import { TICK_RATE } from './config.ts';
import { getCooldownRate, getSkillSpeed } from './actorStats.ts';
import { createSelfContext } from './buffs.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import { getLevel, getOpeningLevel } from './levels.ts';
import { aimActor, getTurnTo } from './movement.ts';
import { getStats } from './stats.ts';
import type { Actor, ActorInput, SkillSlot, Vec2, World } from './world.ts';

/** A skill in use. */
export interface Action {
    /** Key into `Content.skills`. */
    skill: string;
    /** Ticks since it began. Not always whole, see `Actor.leftover`. */
    elapsed: number;
    /** Whether the wind-up is over and it has taken effect. */
    executed: boolean;
    /** The ground position aimed at when it began, or up to now if it still follows the aim. */
    aim: Vec2;
}

/** Called when a skill takes effect, with how many ticks late that is. */
export type OnExecute = (action: Readonly<Action>, ticksLate: number) => void;

/** Absorbs floating point error, so that 0.1 seconds is never a hair more than 6 ticks. */
const TINY = 1e-6;
/** How far from where a skill goes an actor that turns slowly may face, and still start it. */
const FACING_SLACK = 0.3;

/** Further away than this, in world units, there is no way back, such as through a portal. */
const RETURN_WITHIN = 15;

/** Whether a skill that brings its user back has somewhere to go. */
function canReturn(content: Content, { buffs, position }: Actor, skill: string): boolean {
    const { returnsTo } = getSkillDef(content, skill);
    if (returnsTo === undefined) return true;
    const from = buffs[returnsTo]?.from;
    return !!from && Math.hypot(from.x - position.x, from.y - position.y) <= RETURN_WITHIN;
}

/** The skill in a slot, if there is one. It may have a follow-up, see `getNextSkill`. */
export const getSkillIn = (def: ActorDef, slot: SkillSlot): string | undefined =>
    typeof slot === 'number' ? def.skills[slot] : def[slot];

/** Whether an actor has reached the level at which a skill of its kind opens. */
export const isUnlocked = (
    content: Content,
    actor: Pick<Actor, 'kind' | 'experience'>,
    skill: string,
): boolean => getLevel(content, actor) >= getOpeningLevel(getActorDef(content, actor.kind), skill);

/**
 * What a slot would use right now, which is the follow-up of its skill if that is due. Nothing while
 * the skill is locked, which client and server go by alike.
 */
export function getNextSkill(content: Content, actor: Actor, slot: SkillSlot): string | undefined {
    const skill = getSkillIn(getActorDef(content, actor.kind), slot);
    if (skill === undefined || !isUnlocked(content, actor, skill)) return undefined;
    const { followUp } = getSkillDef(content, skill);
    if (!followUp) return skill;
    const { stacks = 0 } = actor.buffs[followUp.buff] ?? {};
    const isDue = stacks >= followUp.stacks && canReturn(content, actor, followUp.skill);
    return isDue ? followUp.skill : skill;
}

/** Whether a skill, or else its follow-up, is the one in use. */
export const isInUse = (content: Content, { action }: Actor, skill: string): boolean =>
    action !== null &&
    (action.skill === skill || action.skill === getSkillDef(content, skill).followUp?.skill);

/**
 * How many more times a skill can be used right now. Its cooldown counts until all charges are back,
 * so one number is enough. `tolerance` is in ticks.
 */
export function getCharges(
    content: Content,
    actor: Actor,
    skill: string,
    tolerance = TINY,
): number {
    const { charges = 1, cooldown = 0 } = getSkillDef(content, skill);
    const left = (actor.cooldowns[skill] ?? 0) - tolerance;
    return left <= 0 ? charges : Math.max(0, charges - Math.ceil(left / (cooldown * TICK_RATE)));
}

/** Whether a skill has cooled down. */
export const isReady = (content: Content, actor: Actor, skill: string): boolean =>
    getCharges(content, actor, skill) > 0;

/** Whether a skill's user has what it takes, whatever its cooldown. */
export function hasNeeds(content: Content, actor: Actor, skill: string): boolean {
    const def = getSkillDef(content, skill);
    return def.canUse ? def.canUse(createSelfContext(content, actor)) : true;
}

/** How close a skill's user is to having what it takes, from 0 to 1. */
export function getReadiness(content: Content, actor: Actor, skill: string): number {
    const def = getSkillDef(content, skill);
    if (!def.getReadiness) return hasNeeds(content, actor, skill) ? 1 : 0;
    return def.getReadiness(createSelfContext(content, actor));
}

/** Whether now is a good moment for a skill, whatever its cooldown. */
export function isWorthUsing(content: Content, actor: Actor, skill: string): boolean {
    const def = getSkillDef(content, skill);
    return def.shines?.(createSelfContext(content, actor)) ?? false;
}

/** Whether a skill whose time is up goes on, because its user holds on to it and can pay for it. */
function isSustained(
    content: Content,
    actor: Actor,
    { channel }: SkillDef,
    { ticksOver, pace }: { ticksOver: number; pace: number },
    slot: SkillSlot | undefined,
): boolean {
    if (!channel || slot === undefined) return false;
    const held = getSkillIn(getActorDef(content, actor.kind), slot);
    if (held === undefined || !isInUse(content, actor, held)) return false;
    const payments = (ticks: number) => Math.floor((ticks + TINY) / (channel.every * TICK_RATE));
    if (payments(ticksOver) === payments(ticksOver - pace)) return true;
    return channel.pay(createSelfContext(content, actor));
}

/** Counts down by one tick, or more for someone faster, and leaves out what is ready. */
function coolDown(content: Content, actor: Actor): void {
    const cooling = Object.entries(actor.cooldowns);
    if (cooling.length === 0) return;
    const rate = getCooldownRate(content, actor);
    const { dodge } = getActorDef(content, actor.kind);
    const dodgeRate = rate + Math.max(0, getStats(content, actor).dodgeRecovery);
    actor.cooldowns = Object.fromEntries(
        cooling
            .map(([skill, ticks]) => [skill, ticks - (skill === dodge ? dodgeRate : rate)] as const)
            .filter(([, ticks]) => ticks > TINY),
    );
}

/** How far the current wind-up has come, from 0 to 1. Undefined when not winding up. */
export function getWindupProgress(actor: Actor, content: Content): number | undefined {
    if (!actor.action) return undefined;
    const { windup } = getSkillDef(content, actor.action.skill);
    const progress = actor.action.elapsed / (windup * TICK_RATE);
    return progress < 1 ? progress : undefined;
}

/** How far the rest of a skill has come since it took effect, from 0 to 1. */
export function getRecoveryProgress(actor: Actor, content: Content): number | undefined {
    if (!actor.action?.executed) return undefined;
    const { windup, recovery } = getSkillDef(content, actor.action.skill);
    const progress = (actor.action.elapsed / TICK_RATE - windup) / recovery;
    return Math.min(1, Math.max(0, progress));
}

/** Whether attacks miss this actor right now. */
export function isEvading(content: Content, { action }: Actor): boolean {
    if (!action?.executed) return false;
    const { windup, evades = 0 } = getSkillDef(content, action.skill);
    return evades > 0 && action.elapsed <= (windup + evades) * TICK_RATE + TINY;
}

/** Starts a skill, if the actor can use it now. */
function startSkill(content: Content, actor: Actor, skill: string, input: ActorInput): void {
    if (!isReady(content, actor, skill) || !hasNeeds(content, actor, skill)) return;
    const { interrupts, aimBy, hitsAllAround, returnsTo } = getSkillDef(content, skill);
    const place = returnsTo === undefined ? undefined : actor.buffs[returnsTo]?.from;
    if (!canReturn(content, actor, skill)) return;
    if (actor.action && (!interrupts || actor.action.skill === skill)) return;
    const { position } = actor;
    const { move } = input;
    const isMoving = move.x !== 0 || move.y !== 0;
    const aim =
        aimBy === 'movement' && isMoving
            ? { x: position.x + move.x, y: position.y + move.y }
            : { ...(place ?? input.aim) };
    const isSlow = getActorDef(content, actor.kind).turnSpeed !== undefined;
    if (isSlow && !hitsAllAround && getTurnTo(actor, aim) > FACING_SLACK) return;
    if (!isSlow || !hitsAllAround) aimActor(actor, aim);
    actor.action = { skill, elapsed: actor.leftover, executed: false, aim };
}

/**
 * Starts the requested skill if the actor can use it, and advances the one in use. Skills take effect
 * on a tick, but the fraction by which they are late counts towards the next one. That way, every
 * bit of extra attack speed makes a difference.
 */
export function updateAction(
    content: Content,
    actor: Actor,
    input: ActorInput | undefined,
    onExecute: OnExecute,
): void {
    coolDown(content, actor);
    if (input?.skill !== undefined) {
        const skill = getNextSkill(content, actor, input.skill);
        if (skill !== undefined) startSkill(content, actor, skill, input);
    }
    actor.leftover = 0;
    const { action } = actor;
    if (!action) return;

    const def = getSkillDef(content, action.skill);
    const windup = def.windup * TICK_RATE;
    const end = windup + def.recovery * TICK_RATE;
    const pace = getSkillSpeed(content, actor, action.skill);
    action.elapsed += pace;
    const ticksOver = action.elapsed - end;
    const isOver = ticksOver >= -TINY;
    if (isOver && !isSustained(content, actor, def, { ticksOver, pace }, input?.skill)) {
        actor.action = null;
        actor.leftover = def.channel ? 0 : Math.min(1, Math.max(0, ticksOver));
    }
    if (!action.executed && action.elapsed >= windup - TINY) {
        action.executed = true;
        actor.luck = (actor.luck + 1) | 0;
        const ticksLate = Math.max(0, action.elapsed - windup) / pace;
        if (def.cooldown) {
            // Only a full set of charges starts to come back now. Otherwise one already does.
            const before = actor.cooldowns[action.skill];
            const now = def.cooldown * TICK_RATE;
            actor.cooldowns[action.skill] = before === undefined ? now - ticksLate : before + now;
        }
        if (actor.inventory && action.skill === getActorDef(content, actor.kind).dodge)
            actor.sinceDodge = 0;
        onExecute(action, ticksLate);
        // Afterwards, so that its code still sees what it uses up.
        if (def.changeSelf) def.changeSelf(createSelfContext(content, actor));
    }
}

/** Stops a skill that can't take being disturbed. */
export function interrupt(content: Content, actor: Actor): void {
    const { action } = actor;
    if (action && !action.executed && getSkillDef(content, action.skill).interruptible) {
        actor.action = null;
    }
}

/** Living actors on another team. */
export function findOpponents(world: World, content: Content, actor: Actor): Actor[] {
    const { team } = getActorDef(content, actor.kind);
    return world.actors.filter(
        (other) => other.health > 0 && getActorDef(content, other.kind).team !== team,
    );
}
