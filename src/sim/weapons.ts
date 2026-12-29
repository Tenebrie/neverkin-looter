import type { Content } from './content.ts';
import type { ItemDef } from './items.ts';
import { hasTag } from './itemTags.ts';
import type { Power } from './stats.ts';
import type { StrikeMaterial } from './strikes.ts';

// What weapons are, and which of them a skill uses. What they come to is in `stats.ts`.

/** What all weapons of a kind have in common, see `Content.weaponKinds`. */
export interface WeaponKindDef {
    /** What it is called in the middle of a sentence. */
    name: string;
    /**
     * What it strikes with, which skills can need. It sounds like that too, unless a skill says otherwise, see
     * `SkillVfx.strike`.
     */
    strikes: StrikeMaterial;
}

/** What a weapon fires in place of a single shot: so many pellets, each of which deals less by this share. */
export interface PelletsDef {
    count: number;
    less: number;
}

/** What makes an item a weapon. */
export interface WeaponDef {
    /** Its own tag, which skills can need. */
    kind: string;
    /** Which skills it can be used with, apart from those that need its kind. Mixed counts as both. */
    fights: 'melee' | 'ranged' | 'mixed';
    /** What skills that use it grow with, if they leave that to the weapon, see `SkillPower`. */
    power: Power;
    /** What it deals to attacks, before attack damage is added. */
    damage: { min: number; max: number };
    /** The share of that damage which is left while the other hand isn't empty, for weapons that want it to be. */
    pairedShare?: number;
    /** Makes its attacks fire pellets, for those that go by it. Its tooltip says so. One that deals everything, if missing. */
    pellets?: PelletsDef;
    /** How fast it attacks: 1.2 is a fifth faster than bare hands. */
    speed?: number;
}

/**
 * What a weapon deals in a second of attacking, before affixes and everything else its wearer has: its average damage, with
 * all of its pellets, times its speed.
 */
export function getDamagePerSecond({ damage, pellets, speed = 1 }: WeaponDef): number {
    const { count, less } = pellets ?? { count: 1, less: 0 };
    return ((damage.min + damage.max) / 2) * count * (1 - less) * speed;
}

/**
 * The same for all weapons that someone holds, which take turns as in light attacks, each as fast as it is itself: a slow one
 * has a say in it for longer. Nothing for bare hands. Give it weapons as they are in those hands, see `getWeapons`.
 */
export function getDamagePerSecondInTurn(weapons: readonly WeaponDef[]): number {
    if (weapons.length === 0) return 0;
    const rounds = weapons.map((weapon) => ({
        seconds: 1 / (weapon.speed ?? 1),
        perSecond: getDamagePerSecond(weapon),
    }));
    const dealt = rounds.reduce((sum, { seconds, perSecond }) => sum + perSecond * seconds, 0);
    return dealt / rounds.reduce((sum, { seconds }) => sum + seconds, 0);
}

/**
 * The weapons that a skill uses, of those its user holds, the main hand first. Two of them take
 * turns. Undefined if none fits, and empty for bare hands, which count as melee.
 */
export function pickWeapons<
    Held extends Pick<ItemDef, 'tags' | 'weakType' | 'fills'> & { weapon: WeaponDef },
>(
    { weaponKinds }: Pick<Content, 'weaponKinds'>,
    held: readonly Held[],
    needs: string | undefined,
): readonly Held[] | undefined {
    if (needs === undefined) return held;
    if (held.length === 0) return needs === 'melee' ? held : undefined;
    const fitting = held.filter(
        (item) => hasTag(item, needs) || weaponKinds?.[item.weapon.kind]?.strikes === needs,
    );
    return fitting.length > 0 ? fitting : undefined;
}
