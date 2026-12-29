import type { BaseStat } from '../content/glossary.ts';
import type { Content } from '../sim/content.ts';
import { getItemDef } from '../sim/items.ts';
import type { StatName } from '../sim/stats.ts';
import { getAttackDamage, getPower, getStats, getWeaponSpeed } from '../sim/stats.ts';

// What an item's base comes to, as the simulation says it of someone who wears nothing else.

/** Someone without any stats, whose only slot takes the item. */
const WEARER = 'workshopWearer';

export interface ItemMeasures {
    /** What it adds, without what is 0. */
    stats: Readonly<Partial<Record<StatName, number>>>;
    weapon?: {
        least: number;
        most: number;
        /** 1 is as fast as bare hands. */
        speed: number;
        /**
         * What a skill that deals 100% of the weapon's own power, attack damage or spell power, deals
         * each second, if bare hands would use it once a second.
         */
        perSecond: number;
    };
}

/** The same at every item level, as only affixes grow with it. */
export function measureItem(content: Content, kind: string): ItemMeasures {
    const { wornOn, weapon } = getItemDef(content, kind);
    const [takes = ''] = [wornOn].flat();
    const slot = { name: takes, label: takes, takes, at: { x: 0, y: 0 } };
    const size = { width: 1, height: 1 };
    const measured: Content = {
        ...content,
        actors: {
            [WEARER]: {
                ...{ team: 'players', skills: [], maxHealth: 1 },
                ...{ radius: 1, moveSpeed: 1, acceleration: 1 },
                body: { slots: [{ ...slot, size }], size },
            },
        },
    };
    const item = { id: 1, kind, level: 1 };
    const actor = { kind: WEARER, buffs: {}, inventory: { bag: [], worn: { [takes]: item } } };
    const all = Object.entries(getStats(measured, actor)) as [StatName, number][];
    const stats = Object.fromEntries(all.filter(([, value]) => value !== 0));
    if (!weapon) return { stats };
    const speed = getWeaponSpeed(measured, actor);
    return {
        stats,
        weapon: {
            least: getAttackDamage(measured, actor, 0),
            most: getAttackDamage(measured, actor, 1),
            speed,
            perSecond: getPower(measured, actor, weapon.power) * speed,
        },
    };
}

/**
 * What one of each stat is worth, in points of which a whole outfit has about 100. Fitted by hand to
 * the outfits, which are meant to be worth the same, so it is a yardstick to find outliers with and
 * no rule of the game.
 */
const WORTH: Readonly<Record<Exclude<BaseStat, `${string}Resistance`>, number>> = {
    attackDamage: 19,
    spellPower: 2,
    armor: 4.4,
    evasion: 3,
    health: 2,
    barrier: 4.5,
    naturalHealthRecovery: 40,
    haste: 6.5,
    movementSpeed: 200,
    might: 5,
    ferocity: 1.7,
    tempo: 5,
    precision: 4,
    healingPower: 4,
    thorns: 8,
    fortitude: 60,
    naturalResistanceRecovery: 60,
};
const RESISTANCE_WORTH = 0.6;

/** What so much of one stat is worth. */
export function getWorthOf(stat: StatName, value: number): number {
    const known = (WORTH as Partial<Record<StatName, number>>)[stat];
    return value * (known ?? (stat.endsWith('Resistance') ? RESISTANCE_WORTH : 0));
}

/** What its stats are worth together, without a weapon's damage. */
export const getStatWorth = ({ stats }: Pick<ItemMeasures, 'stats'>): number =>
    (Object.entries(stats) as [StatName, number][]).reduce(
        (sum, [stat, value]) => sum + getWorthOf(stat, value),
        0,
    );
