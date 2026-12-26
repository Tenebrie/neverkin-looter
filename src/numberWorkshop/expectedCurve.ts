import { TYPICAL_HEALTH } from '../content/auctionRules.ts';
import { getPowerFactor } from '../sim/powerCurve.ts';

// What the game should come to at each level, as agreed with the user on 2026-12-26, see `docs/balance.md`.
// Nothing in the game goes by it yet: it is what the game is measured against.

/** The mob that everything is measured by, at level 1. */
export const IDEAL_MOB = { health: 50, damagePerSecond: 10 } as const;

/** The player who fights it, at level 1, with skills at the agreed prices. */
export const IDEAL_PLAYER = {
    health: TYPICAL_HEALTH,
    /** Attack damage and spell power together, however a player splits them, in points of attack damage. */
    power: 20,
    damagePerSecond: { builder: 17, spender: 33, both: 25 },
} as const;

/** How many times as much they deal to five enemies as to one. */
export const FIVE_ENEMIES_FACTOR = 3;

/** How long they stand in front of the ideal mob without healing, at every level. */
export const SECONDS_TO_DIE = IDEAL_PLAYER.health / IDEAL_MOB.damagePerSecond;

/** How many times the curve is fine, and from where on something is broken. */
export const BAND = { least: 0.5, most: 3, broken: 10 } as const;

export type EnemyCount = 1 | 5;

/** Classes that nothing is measured for yet, as their skills aren't ready (the user, 2026-12-26). */
export const NOT_READY: readonly string[] = ['dancer'];

/** An amount that is this much at level 1, at any level. */
export const getExpected = (atFirst: number, level: number): number =>
    atFirst * getPowerFactor(level);

export const getExpectedDamage = (
    enemies: EnemyCount,
    level: number,
    part: keyof typeof IDEAL_PLAYER.damagePerSecond = 'both',
): number =>
    getExpected(IDEAL_PLAYER.damagePerSecond[part], level) *
    (enemies === 5 ? FIVE_ENEMIES_FACTOR : 1);

/** Players who only want their own stats. The share of `IDEAL_PLAYER.power` that each kind has of either. */
export const BUILDS = {
    attack: { name: 'Attack damage', attack: 1, spell: 0 },
    hybrid: { name: 'Hybrid', attack: 0.5, spell: 0.5 },
    spell: { name: 'Spell power', attack: 0, spell: 1 },
} as const;

export type Build = keyof typeof BUILDS;
export const BUILD_NAMES = Object.keys(BUILDS) as Build[];
