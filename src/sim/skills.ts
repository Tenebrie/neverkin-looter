import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { Actor, ActorInput, Vec2, World } from './world.ts';

/** A skill in use. */
export interface Action {
    /** Key into `Content.skills`. */
    skill: string;
    /** Ticks since it began. Not always whole, see `Actor.leftover`. */
    elapsed: number;
    /** Whether the wind-up is over and it has taken effect. */
    executed: boolean;
    /** The ground position aimed at when it began. Like facing, it can't change after that. */
    aim: Vec2;
}

/** Called when a skill takes effect, with how many ticks late that is. */
export type OnExecute = (action: Readonly<Action>, ticksLate: number) => void;

/** Absorbs floating point error, so that 0.1 seconds is never a hair more than 6 ticks. */
const TINY = 1e-6;

/** Whether a skill has cooled down. */
export const isReady = (actor: Actor, skill: string): boolean => !(skill in actor.cooldowns);

/** Counts down by one tick, and leaves out what is ready. */
function coolDown(actor: Actor): void {
    const cooling = Object.entries(actor.cooldowns);
    if (cooling.length === 0) return;
    actor.cooldowns = Object.fromEntries(
        cooling
            .map(([skill, ticks]) => [skill, ticks - 1] as const)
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

/**
 * Starts the requested skill if the actor is free, and advances the one in use. Skills take effect
 * on a tick, but the fraction by which they are late counts towards the next one. That way, every
 * bit of extra attack speed makes a difference.
 */
export function updateAction(
    content: Content,
    actor: Actor,
    input: ActorInput | undefined,
    onExecute: OnExecute,
): void {
    coolDown(actor);
    if (!actor.action && input) {
        const { skills, recall } = getActorDef(content, actor.kind);
        const skill = input.recall ? recall : skills[input.skill ?? -1];
        if (skill !== undefined && isReady(actor, skill)) {
            const aim = { ...input.aim };
            actor.action = { skill, elapsed: actor.leftover, executed: false, aim };
        }
    }
    actor.leftover = 0;
    const { action } = actor;
    if (!action) return;

    const def = getSkillDef(content, action.skill);
    const windup = def.windup * TICK_RATE;
    const end = windup + def.recovery * TICK_RATE;
    action.elapsed++;
    if (action.elapsed >= end - TINY) {
        actor.action = null;
        actor.leftover = Math.min(1, Math.max(0, action.elapsed - end));
    }
    if (!action.executed && action.elapsed >= windup - TINY) {
        action.executed = true;
        actor.luck = (actor.luck + 1) | 0;
        const ticksLate = Math.max(0, action.elapsed - windup);
        if (def.cooldown) actor.cooldowns[action.skill] = def.cooldown * TICK_RATE - ticksLate;
        onExecute(action, ticksLate);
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
