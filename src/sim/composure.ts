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
    /**
     * What everyone gains each time that they do lose control, when all that was worn down also comes back. So
     * it gets harder every time. What is above 100 has to be worn down first.
     */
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
    /** What they have gained in all, without what is worn down. */
    readonly gained: number;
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

function shiftComposure(
    actor: Actor,
    buff: BuffName,
    { rest = 0, ...shift }: Omit<ComposureShift, 'ticksLeft'>,
): void {
    const ticksLeft = COMPOSURE.pause * TICK_RATE;
    const next = { ...shift, ...(rest !== 0 && { rest }), ticksLeft };
    actor.composure = { ...actor.composure, [buff]: next };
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
    const { by = 0, gained = 0, rest = 0 } = actor.composure?.[buff] ?? {};
    // Stacks that were too many are owed only while they last.
    const left = amount - taken + (least > 0 ? Math.max(0, rest) : rest);
    const stacks = Math.max(least, Math.floor(left + TINY));
    shiftComposure(actor, buff, { by: by - taken / holds, gained, rest: left - stacks });
    return stacks;
}

/** They lost control. Their composure comes back, and is higher than the last time. */
export function gainComposure(actor: Actor, buff: BuffName): void {
    const gained = (actor.composure?.[buff]?.gained ?? 0) + COMPOSURE.gain;
    shiftComposure(actor, buff, { by: gained, gained });
}

/** Lets a tick pass for everyone's composure. */
export function settleComposure(actor: Actor): void {
    if (!actor.composure) return;
    const step = COMPOSURE.returns / TICK_RATE;
    const settle = (value: number) => Math.sign(value) * Math.max(0, Math.abs(value) - step);
    const next = Object.entries(actor.composure).flatMap(([buff, shift]) => {
        const { ticksLeft } = shift;
        if (ticksLeft > 0) return [[buff, { ...shift, ticksLeft: ticksLeft - 1 }] as const];
        const [by, gained] = [settle(shift.by), settle(shift.gained)];
        return by === 0 && gained === 0 ? [] : [[buff, { by, gained, ticksLeft }] as const];
    });
    if (next.length > 0) actor.composure = Object.fromEntries(next);
    else delete actor.composure;
}
