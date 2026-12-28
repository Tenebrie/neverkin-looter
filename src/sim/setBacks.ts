import { getMaxHealth, getSkillSpeed, isBoss, isHeavy } from './actorStats.ts';
import { HOLD_SECONDS } from './aiming.ts';
import { TICK_RATE } from './config.ts';
import type { AttackKind, Content } from './content.ts';
import { getSkillDef, isPlayer } from './content.ts';
import type { Actor } from './world.ts';

// What a hit does to an attack that a monster is winding up: it goes back by a moment, so that it lands later. It is no
// loss of control, so composure has no part in it: Dazed and the like end the attack altogether.

export interface SetBackRules {
    /** Seconds for each tenth of its health that a hit takes, by which attack of a weapon it is. All others count as light. */
    light: number;
    heavy: number;
    /** The share of its health that a hit has to take, or nothing happens. */
    from: number;
    /** The part of it that someone heavy still feels, such as a rare. Bosses never do. */
    onHeavy: number;
}
export const SET_BACK: Readonly<SetBackRules> = {
    light: 0.3,
    heavy: 0.45,
    from: 0.03,
    onHeavy: 0.6,
};
/** The longest that a hit stops someone who walks, and how long nothing stops them again after that, in seconds. */
const LONGEST_HALT = 0.4;
const HALT_PAUSE = 0.5;

/**
 * Someone lost this much health to a hit and lives. What they wind up goes back by as much time as the hit is worth, but
 * all hits together never by more than it takes, or it might never come. For the last moment before it lands nothing
 * holds it up any more, as whoever steps out of it goes by when it was about to. If they only walk, they stop.
 */
export function setBack(
    content: Content,
    actor: Actor,
    { lost, attack = 'light' }: { lost: number; attack?: AttackKind | undefined },
    tuned: Partial<SetBackRules> | undefined,
): void {
    const rules = { ...SET_BACK, ...tuned };
    const share = lost / getMaxHealth(content, actor);
    if (share < rules.from || isPlayer(content, actor) || isBoss(content, actor)) return;
    const felt = isHeavy(content, actor) ? rules.onHeavy : 1;
    const seconds = share * 10 * rules[attack] * felt;
    if (seconds <= 0) return;
    const { action } = actor;
    if (!action) {
        actor.halt ??= Math.ceil(Math.min(LONGEST_HALT, seconds) * TICK_RATE);
        return;
    }
    if (action.executed) return;
    const windup = getSkillDef(content, action.skill).windup * TICK_RATE;
    const pace = getSkillSpeed(content, actor, action.skill);
    if (windup - action.elapsed <= HOLD_SECONDS * TICK_RATE * pace) return;
    const { setBack: before = 0 } = action;
    const by = Math.min(seconds * TICK_RATE * pace, action.elapsed, windup - before);
    if (by <= 0) return;
    action.elapsed -= by;
    action.setBack = before + by;
}

/** Lets a tick pass for someone whom a hit stopped. Returns whether they still stand. */
export function passHalt(actor: Actor): boolean {
    if (actor.halt === undefined) return false;
    const stands = actor.halt > 0;
    actor.halt--;
    if (actor.halt <= -HALT_PAUSE * TICK_RATE) delete actor.halt;
    return stands;
}
