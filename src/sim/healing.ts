import type { Content } from './content.ts';
import { getPointShare } from './statPoints.ts';
import type { DamageMix, HealingType } from './stats.ts';
import { getHealingShare, getStats, HEALING_TYPES } from './stats.ts';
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

/** What one type of a hit does to an ally in its way. */
export interface Mending {
    type: HealingType;
    /** How much of the hit was this type. */
    share: number;
    healing: Healing;
}

/**
 * What a hit of this much damage does to an ally instead: each type of its mix that heals gives back a
 * share of the damage it would have been, see `HealingTypeDef.heals`. The amount has everything in it that
 * increases the damage, and this adds only the healer's Healing Power.
 */
export function countMendings(
    content: Content,
    healer: Actor,
    damage: number,
    mix: DamageMix,
): Mending[] {
    if (getHealingShare(mix) === 0) return [];
    return HEALING_TYPES.flatMap((type) => {
        const { [type]: share = 0 } = mix;
        const { heals = 0 } = content.damageTypes?.[type] ?? {};
        if (share <= 0 || heals <= 0) return [];
        return [{ type, share, healing: countHealing(content, healer, damage * share * heals) }];
    });
}

/** What nobody brings about, such as Natural Health Recovery, or what was counted before and comes over time. */
export const asItIs = (amount: number): Healing => toHealing(amount);
