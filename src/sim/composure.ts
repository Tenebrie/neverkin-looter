import { getFirmness } from './stats.ts';
import { isHeavy } from './actorStats.ts';
import type { Content } from './content.ts';
import type { BuffName } from './names.ts';
import { TICK_RATE } from './config.ts';
import type { Actor } from './world.ts';

// How anyone resists losing control, such as being thrown into the air. It works like the resistances against
// damage: it takes its share of whatever builds up, and wears down by that.

/** What `BuffDef.builtUpBy` builds up to, and what a single throw, stun or the like adds without composure. */
export const FULL_BUILD_UP = 100;

export const COMPOSURE = {
    /** What someone heavy has, in percent. Everyone else has none. */
    ofHeavy: 100,
    /** What everyone gains each time that they do lose control. */
    gain: 20,
    /** The buildup that each percent takes away before it is worn down. Fortitude raises it. */
    holds: 5,
    /** It starts to go back to what is usual after this many seconds without a new attempt. */
    pause: 6,
    /** By this many percent every second. */
    returns: 5,
};

/** Absorbs floating point error. */
const TINY = 1e-6;

/** What someone's composure differs from their usual one by, against one way to lose control. */
export interface ComposureShift {
    readonly by: number;
    /** How long it still stays as it is. */
    readonly ticksLeft: number;
    /** What has built up beyond the whole stacks that were given for it. Less than 0 if those were too many. */
    readonly rest?: number;
}

/** The part of a buildup that they take away right now, in percent. */
export function getComposure(content: Content, actor: Actor, buff: BuffName): number {
    const usual = isHeavy(content, actor) ? COMPOSURE.ofHeavy : 0;
    return Math.min(100, Math.max(0, usual + (actor.composure?.[buff]?.by ?? 0)));
}

function shiftComposure(actor: Actor, buff: BuffName, by: number, rest = 0): void {
    const shift = {
        ...(rest !== 0 && { rest }),
        by: (actor.composure?.[buff]?.by ?? 0) + by,
        ticksLeft: COMPOSURE.pause * TICK_RATE,
    };
    actor.composure = { ...actor.composure, [buff]: shift };
}

/**
 * Takes its share of what would build up, which wears it down. Returns how many stacks are left of it, at least
 * `least`. What doesn't make a whole one counts towards the next, so that many small hits add up to a large one.
 */
export function resistBuildUp(
    content: Content,
    actor: Actor,
    buff: BuffName,
    amount: number,
    least: number,
): number {
    const taken = (amount * getComposure(content, actor, buff)) / 100;
    const holds = COMPOSURE.holds * getFirmness(content, actor);
    const left = amount - taken + (actor.composure?.[buff]?.rest ?? 0);
    const stacks = Math.max(least, Math.floor(left + TINY));
    shiftComposure(actor, buff, -taken / holds, left - stacks);
    return stacks;
}

/** They lost control, and will bear the same better. */
export const gainComposure = (actor: Actor, buff: BuffName): void =>
    shiftComposure(actor, buff, COMPOSURE.gain);

/** Lets a tick pass for everyone's composure. */
export function settleComposure(actor: Actor): void {
    if (!actor.composure) return;
    const step = COMPOSURE.returns / TICK_RATE;
    const next = Object.entries(actor.composure).flatMap(([buff, { by, ticksLeft, ...rest }]) => {
        if (ticksLeft > 0) return [[buff, { by, ticksLeft: ticksLeft - 1, ...rest }] as const];
        const left = Math.sign(by) * Math.max(0, Math.abs(by) - step);
        return left === 0 ? [] : [[buff, { by: left, ticksLeft }] as const];
    });
    if (next.length > 0) actor.composure = Object.fromEntries(next);
    else delete actor.composure;
}
