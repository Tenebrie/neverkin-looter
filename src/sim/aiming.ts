import { getRadius, getSkillSpeed } from './actorStats.ts';
import type { Wish } from './auction.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getSkillDef } from './content.ts';
import type { Ground } from './ground.ts';
import type { Actor, ActorInput, World } from './world.ts';

// Monsters go on turning towards whom they attack, slowly, so that a single step to the side isn't enough. Players
// don't: their skills go by their own aim, see `SkillDef.followsAim`.

/** How the user of an attack goes on turning while it hasn't let go of everything yet. */
export interface TrackingDef {
    /** In radians per second. */
    speed: number;
    /** For how many seconds it holds still before it lands, if longer than `HOLD_SECONDS`. */
    holds?: number;
    /** When it lets go again after it took effect, in seconds since then, for a volley. The first comes first. */
    again?: readonly number[];
}

/**
 * Nobody turns for so many seconds before something lands that is warned of, so that one sees where that will be and can
 * step out. What gives no warning turns until it lets go.
 */
export const HOLD_SECONDS = 0.2;

/** Absorbs floating point error. */
const TINY = 1e-6;

/**
 * How fast an actor turns towards its target this tick, in radians per second. 0 while it holds still, as something
 * is about to land. Undefined if it isn't using an attack that turns, or has let go of all of it.
 */
export function getTrackingSpeed(content: Content, actor: Actor): number | undefined {
    const { action } = actor;
    if (!action) return undefined;
    const { windup, tracks, isWarned = false } = getSkillDef(content, action.skill);
    if (!tracks) return undefined;
    const { speed, holds = 0, again = [] } = tracks;
    /** Ticks since it took effect, or until then if negative. They are as long as for everyone, however fast its user is. */
    const since =
        (action.elapsed - windup * TICK_RATE) /
        getSkillSpeed(content, actor, 'heard', action.skill);
    const shots = again.map((seconds) => seconds * TICK_RATE);
    const next = action.executed ? shots.findIndex((at) => at > since + TINY) : -1;
    if (action.executed && next < 0) return undefined;
    const hold = Math.max(holds, isWarned ? HOLD_SECONDS : 0) * TICK_RATE;
    const lands = shots[next] ?? 0;
    // Shots that come faster than this leave no time to hold still in between, so it turns all the way.
    const hasTime = !action.executed || lands - (shots[next - 1] ?? 0) >= 2 * hold - TINY;
    // The turn that is about to come is over by then.
    const left = lands - since - 1;
    return hasTime && left < hold - TINY ? 0 : speed;
}

/** Whether an actor is in the middle of an attack that still goes by where its target is. */
function isAiming(content: Content, actor: Actor): boolean {
    if (!actor.action) return false;
    const { carries } = getSkillDef(content, actor.action.skill);
    const isSteering =
        carries?.by === 'dash' && carries.steering !== 'none' && carries.steering.by === 'aim';
    return isSteering || getTrackingSpeed(content, actor) !== undefined;
}

/**
 * What someone who decides for themselves does this tick, with their aim on the one whom they chose for the attack that
 * they are in the middle of, whoever is closer by now. If that one is gone, they aim at nobody, and turn no further.
 */
export function keepTarget(
    world: World,
    content: Content,
    actor: Actor,
    ground: Pick<Ground, 'route'>,
    wish: Wish | undefined,
): ActorInput | undefined {
    const { action, position } = actor;
    if (action?.target === undefined || !isAiming(content, actor))
        return wish?.against === undefined ? wish : { ...wish, target: wish.against };
    const target = world.actors.find(({ id, health }) => id === action.target && health > 0);
    // Whoever went through a portal still lives, but nobody can get to them.
    const isThere =
        target && ground.route(position, target.position, getRadius(content, actor)) !== undefined;
    const aim = { ...(isThere ? target.position : position) };
    return { move: { x: 0, y: 0 }, ...wish, aim };
}
