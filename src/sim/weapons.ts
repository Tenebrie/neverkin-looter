import type { Power } from './stats.ts';

// What weapons are, and which of them a skill uses. What they come to is in `stats.ts`.

/** What makes an item a weapon. */
export interface WeaponDef {
    /** Its own tag, which skills can need. */
    kind: string;
    /** More tags, beside its kind, how it fights and its power, see `hasTag`. */
    tags?: readonly string[];
    /** Which skills it can be used with, apart from those that need its kind. Mixed counts as both. */
    fights: 'melee' | 'ranged' | 'mixed';
    /** What skills that use it grow with, if they leave that to the weapon, see `SkillPower`. */
    power: Power;
    /** What it deals to attacks, before attack damage is added. */
    damage: { min: number; max: number };
    /** How fast it attacks: 1.2 is a fifth faster than bare hands. */
    speed?: number;
    /** Multiplies how far skills with a value that scales with `weapon` reach. 1 if missing. */
    reach?: number;
}

/** Whether a weapon has a tag, which skills and affixes can need, see `SkillDef.needs`. */
export const hasTag = (
    { kind, fights, power, tags = [] }: Pick<WeaponDef, 'kind' | 'fights' | 'power' | 'tags'>,
    tag: string,
): boolean =>
    [kind, fights, power, ...tags].includes(tag) ||
    (fights === 'mixed' && (tag === 'melee' || tag === 'ranged'));

/**
 * The weapons that a skill uses, of those its user holds, the main hand first. Two of them take
 * turns. Undefined if none fits, and empty for bare hands, which count as melee.
 */
export function pickWeapons<Held extends { weapon: WeaponDef }>(
    held: readonly Held[],
    needs: string | undefined,
): readonly Held[] | undefined {
    if (needs === undefined) return held;
    if (held.length === 0) return needs === 'melee' ? held : undefined;
    const fitting = held.filter(({ weapon }) => hasTag(weapon, needs));
    return fitting.length > 0 ? fitting : undefined;
}
