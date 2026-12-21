import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import type { DamageMix, DamageType, StatLine, StatName } from '../sim/stats.ts';
import { DAMAGE_TYPES } from '../sim/stats.ts';

// How stats read, wherever players see them.

/** Stats that are counted as they are, rather than as shares. */
const FLAT: ReadonlySet<StatName> = new Set([
    'attackDamage',
    'spellPower',
    'health',
    'armor',
    'barrier',
    'regeneration',
]);

const NAMES: Partial<Record<StatName, string>> = {
    attackDamage: 'Attack damage',
    spellPower: 'Spell power',
    increased: 'Damage',
    attackIncreased: 'Attack damage',
    spellIncreased: 'Spell damage',
    precision: 'Precision',
    ferocity: 'Ferocity',
    haste: 'Haste',
    tempo: 'Tempo',
    health: 'Health',
    armor: 'Armor',
    barrier: 'Barrier',
    regeneration: 'Regeneration',
    fortitude: 'Fortitude',
    restoration: 'Restoration',
};

export const getTypeName = (content: Content, type: DamageType): string =>
    content.damageTypes?.[type].name ?? type;

/** What a stat is called. */
export function getStatName(content: Content, stat: StatName): string {
    const known = NAMES[stat];
    if (known) return known;
    const type = DAMAGE_TYPES.find((one) => stat.startsWith(one)) ?? 'physical';
    const name = getTypeName(content, type);
    return stat.endsWith('Resistance') ? `${name} resistance` : `${name} damage`;
}

const round = (value: number) => Number(value.toFixed(1));

/** A stat's value as it reads after its name, such as `+12%` or `20`. */
export function formatStat(stat: StatName, value: number): string {
    if (stat.endsWith('Resistance')) return `${round(value)}%`;
    if (stat === 'regeneration') return `${round(value)}/s`;
    if (FLAT.has(stat)) return `${value < 0 ? '' : '+'}${round(value)}`;
    return `${value < 0 ? '' : '+'}${round(value * 100)}%`;
}

/** The lines of a stat line that aren't zero, in a fixed order. */
export function listStats(content: Content, line: StatLine): [string, string][] {
    return (Object.entries(line) as [StatName, number][])
        .filter(([, value]) => value !== 0)
        .map(([stat, value]) => [getStatName(content, stat), formatStat(stat, value)]);
}

/** Its types as shares, such as `Kinetic 50% · Fire 50%`. */
export function describeMix(content: Content, mix: DamageMix): string {
    const parts = (Object.entries(mix) as [DamageType, number][]).filter(([, share]) => share > 0);
    // One type needs no share.
    if (parts.length === 1) return getTypeName(content, parts[0]![0]);
    return parts
        .map(([type, share]) => `${getTypeName(content, type)} ${Math.round(share * 100)}%`)
        .join(' · ');
}

/** What an item's tooltip lists, after its name and where it goes. */
export function listItemStats(content: Content, def: ItemDef): [string, string][] {
    const lines: [string, string][] = [];
    if (def.damage) lines.push(['Damage', `${def.damage.min}–${def.damage.max}`]);
    if (def.damage && def.speed !== undefined && def.speed !== 1)
        lines.push(['Attack speed', `${Math.round(def.speed * 100)}%`]);
    if (def.types)
        lines.push([def.damage ? 'Deals' : 'Aligned to', describeMix(content, def.types)]);
    return [...lines, ...listStats(content, def.stats ?? {})];
}
