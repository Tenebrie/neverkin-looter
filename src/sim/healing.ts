import type { Content } from './content.ts';
import { getPointShare } from './statPoints.ts';
import { getStats } from './stats.ts';
import type { Actor } from './world.ts';

// Health that is given back. Whoever brings it about adds their Healing Power, and this is the only place
// that counts it. `Combat.heal` takes nothing else, so that nothing can heal without saying who does.

declare const counted: unique symbol;

/** Health to give back, with everything that adds to it. No number to TypeScript. */
export interface Healing {
    readonly [counted]: true;
}

const toHealing = (amount: number): Healing => amount as unknown as Healing;

export const amountOf = (healing: Healing): number => healing as unknown as number;

/** What someone restores with something they do, to themselves or anyone else, and at most so much. */
export function countHealing(
    content: Content,
    healer: Actor,
    amount: number,
    most = Infinity,
): Healing {
    const share = getPointShare(content, healer, getStats(content, healer).healingPower);
    return toHealing(Math.min(most, amount * Math.max(0, 1 + share)));
}

/** What nobody brings about, such as regeneration, or what was counted before and comes over time. */
export const asItIs = (amount: number): Healing => toHealing(amount);
