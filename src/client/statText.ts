import { findAffixDef, readAffixState } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { Item, ItemDef, RolledAffix } from '../sim/items.ts';
import type { DamageMix, DamageType, StatLine, StatName } from '../sim/stats.ts';
import { DAMAGE_TYPES, FLAT_STATS, MORE_STATS } from '../sim/stats.ts';

// How stats read, wherever players see them.

const NAMES: Partial<Record<StatName, string>> = {
    attackDamage: 'Attack Damage',
    spellPower: 'Spell Power',
    increased: 'Damage',
    moreDamage: 'More Damage',
    attackIncreased: 'Attack Damage',
    spellIncreased: 'Spell Damage',
    precision: 'Precision',
    ferocity: 'Ferocity',
    haste: 'Haste',
    tempo: 'Tempo',
    movementSpeed: 'Movement Speed',
    dodgeRecovery: 'Dodge Recovery',
    stealth: 'Stealth',
    health: 'Health',
    armor: 'Armor',
    barrier: 'Barrier',
    barrierSooner: 'Barrier Refills Sooner',
    regeneration: 'Regeneration',
    fortitude: 'Fortitude',
    restoration: 'Restoration',
};

export const getTypeName = (content: Content, type: DamageType): string =>
    content.damageTypes?.[type].name ?? type;

/** What a stat is called, as a name or a label. Within a sentence it goes in lower case. */
export function getStatName(content: Content, stat: StatName): string {
    const known = NAMES[stat];
    if (known) return known;
    const type = DAMAGE_TYPES.find((one) => stat.startsWith(one)) ?? 'physical';
    const name = getTypeName(content, type);
    if (stat.endsWith('Resistance')) return `${name} Resistance`;
    return stat.endsWith('BuildUp') ? `${name} [[Buildup]]` : `${name} Damage`;
}

const round = (value: number) => Number(value.toFixed(1));

/** A stat's value as it reads after its name, such as `+12%` or `20`. */
export function formatStat(stat: StatName, value: number): string {
    if (stat.endsWith('Resistance')) return `${round(value)}%`;
    if (stat === 'regeneration') return `${round(value)}/s`;
    if (stat === 'barrierSooner') return `${round(value)} s`;
    if (FLAT_STATS.has(stat)) return `${value < 0 ? '' : '+'}${round(value)}`;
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

/** What an item's tooltip lists, after its name and where it goes. For its level, see `getGrownDef`. */
export function listItemStats(content: Content, def: ItemDef): [string, string][] {
    const lines: [string, string][] = [];
    if (def.damage) lines.push(['Damage', `${round(def.damage.min)}–${round(def.damage.max)}`]);
    if (def.damage && def.speed !== undefined && def.speed !== 1)
        lines.push(['Attack Speed', `${Math.round(def.speed * 100)}%`]);
    for (const [type, share] of Object.entries(def.types ?? {}) as [DamageType, number][])
        lines.push(['Alignment', `${getTypeName(content, type)} ${round(share * 100)}%`]);
    if (def.weakType) lines.push(['Weak Alignment', getTypeName(content, def.weakType)]);
    return [...lines, ...listStats(content, def.stats ?? {})];
}

/** A stat as words of its own, such as `+3 attack damage`, `+20% static resistance` or `6% more damage`. */
function describeStat(content: Content, stat: StatName, value: number): string {
    if (MORE_STATS.has(stat)) return `${round(value * 100)}% more damage`;
    if (stat === 'barrierSooner') return `Barrier refills ${round(value)} s sooner`;
    const name = getStatName(content, stat).toLowerCase();
    const amount = formatStat(stat, value);
    return `${value > 0 && !amount.startsWith('+') ? '+' : ''}${amount} ${name}`;
}

const describeStats = (content: Content, line: StatLine) =>
    (Object.entries(line) as [StatName, number][])
        .filter(([, value]) => value !== 0)
        .map(([stat, value]) => describeStat(content, stat, value))
        .join(', ');

/** What an affix aligns its wearer with, such as `+30% Static alignment`. */
const describeAlignment = (content: Content, mix: DamageMix) =>
    (Object.entries(mix) as [DamageType, number][])
        .filter(([, share]) => share !== 0)
        .map(
            ([type, share]) =>
                `+${round(share * 100)}% ${getTypeName(content, type)} [[alignment]]`,
        )
        .join(', ');

/**
 * The lines a rolled affix has in its item's tooltip: what it always adds and what it moves of what
 * the wearer deals, what it adds while its condition holds, to the hit after a dodge or against
 * some targets, after what that is, and what else it does. None for an affix that content lacks.
 */
export function describeAffix(
    content: Content,
    item: Item,
    { id, value }: RolledAffix,
): { text: string; conditional: boolean }[] {
    const def = findAffixDef(content, id);
    if (!def) return [];
    const state = readAffixState(def, item, id);
    const always = def.stats && describeStats(content, def.stats(value, state));
    const alignment = def.types?.(value);
    const { when, afterDodge, against } = def;
    const lines = [
        ...(always ? [{ text: always, conditional: false }] : []),
        ...(alignment ? [{ text: describeAlignment(content, alignment), conditional: false }] : []),
        ...(when
            ? [
                  {
                      text: `${when.text}: ${describeStats(content, when.stats(value, state))}`,
                      conditional: true,
                  },
              ]
            : []),
        ...(afterDodge
            ? [
                  {
                      text: `${afterDodge.text}: ${describeStats(content, afterDodge.stats(value))}`,
                      conditional: false,
                  },
              ]
            : []),
        ...(against
            ? [
                  {
                      text: `${against.text}: ${describeStats(content, against.stats(value))}`,
                      conditional: false,
                  },
              ]
            : []),
        ...(def.describe ? [{ text: def.describe(round(value)), conditional: false }] : []),
    ];
    return lines;
}
