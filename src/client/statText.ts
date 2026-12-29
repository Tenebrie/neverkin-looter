import type { Alteration } from '../sim/affixes.ts';
import { findWornEffect, readAffixState } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { Item, ItemDef, RolledAffix } from '../sim/items.ts';
import type { DamageMix, DamageType, StatLine, StatName } from '../sim/stats.ts';
import { DAMAGE_TYPES, FLAT_STATS, HARMFUL_TYPES, MORE_STATS, resistanceOf } from '../sim/stats.ts';
import {
    getAlignmentName,
    getAskedName,
    getBuildUpName,
    getModifiersName,
    getResistanceName,
    getWeakAlignmentName,
} from './keywords.ts';
import type { WeaponDef } from '../sim/weapons.ts';
import { getDamagePerSecond } from '../sim/weapons.ts';
import { listStats } from './statOrder.ts';

// How stats read, wherever players see them.

const NAMES: Partial<Record<StatName, string>> = {
    attackDamage: 'Attack Damage',
    spellPower: 'Spell Power',
    might: 'Might',
    moreDamage: 'More Damage',
    criticalChance: 'Critical Chance',
    criticalDamage: 'Critical Damage',
    precision: 'Precision',
    ferocity: 'Ferocity',
    haste: 'Haste',
    weaponSpeed: 'Attack Speed',
    tempo: 'Tempo',
    areaOfEffect: 'Area of Effect',
    movementSpeed: 'Move Speed',
    castSlowReduced: 'Skill Slowdown Reduced',
    dodgeRecovery: 'Dodge Recovery',
    stealth: 'Stealth',
    buildUpKept: 'Buildup Kept',
    strikeOnTarget: 'Lightning on the Struck',
    strikeNearby: 'Lightning on Others Nearby',
    recentlyLonger: 'Recently',
    stationaryLonger: 'Stationary',
    fullHealthMargin: 'Full Health Margin',
    lowHealthMargin: 'Low Health Threshold',
    health: 'Health',
    armor: 'Armor',
    evasion: 'Evasion',
    evasionCharges: 'Evasion Charges',
    evasionRecovery: 'Evasion Recovery',
    evasionThreshold: 'Evasion Threshold',
    barrier: 'Barrier',
    barrierRetention: 'Barrier Retention',
    naturalHealthRecovery: 'Natural Health Recovery',
    vampirism: 'Vampirism',
    healingPower: 'Healing Power',
    thorns: 'Thorns',
    fortitude: 'Fortitude',
    naturalResistanceRecovery: 'Natural Resistance Recovery',
};

/** What some are called where there is little room. */
const SHORT_NAMES: Partial<Record<StatName, string>> = {
    naturalHealthRecovery: 'Health Recovery',
    naturalResistanceRecovery: 'Resistance Recovery',
};

export const getTypeName = (content: Content, type: DamageType): string =>
    content.damageTypes?.[type].name ?? type;

/** What a stat is called, as a name or a label. */
export function getStatName(content: Content, stat: StatName): string {
    const known = NAMES[stat];
    if (known) return known;
    // Such as those of what a class spends, which only content has a name for.
    const named = content.glossary?.[stat]?.name;
    if (named) return named;
    const type = DAMAGE_TYPES.find((one) => stat.startsWith(one)) ?? 'physical';
    if (stat.endsWith('BuildUp')) return `[[${getBuildUpName(content, type)}]]`;
    const name = getTypeName(content, type);
    return stat.endsWith('Resistance') ? getResistanceName(name) : `${name} Damage`;
}

const round = (value: number) => Number(value.toFixed(1));

/** What stands after the numbers of stats that are neither plain amounts nor shares. */
const UNITS: Partial<Record<StatName, string>> = {
    naturalHealthRecovery: '/s',
    resourceRecovery: '/s',
    recentlyLonger: ' s',
    stationaryLonger: ' s',
};

/** A stat's value in the unit that it shows in, and that. */
function toShown(stat: StatName, value: number): { amount: number; unit: string } {
    if (stat.endsWith('Resistance')) return { amount: round(value), unit: '%' };
    if (FLAT_STATS.has(stat)) return { amount: round(value), unit: UNITS[stat] ?? '' };
    return { amount: round(value * 100), unit: '%' };
}

/** A stat's value as it reads after its name, such as `+12%` or `20`. */
export function formatStat(stat: StatName, value: number): string {
    const { amount, unit } = toShown(stat, value);
    const isBare = value < 0 || stat.endsWith('Resistance') || unit === '/s';
    return `${isBare ? '' : '+'}${amount}${unit}`;
}

/**
 * How much more or less there is of a stat, or damage per second, always with a sign, such as `+6.8` or `−30%`. It is the
 * difference between the numbers as they show, so that players who work it out get the same. Undefined if they show the same.
 */
export function formatChange(
    stat: StatName | 'damagePerSecond',
    before: number,
    after: number,
): string | undefined {
    const [had, has] = [before, after].map((value) =>
        stat === 'damagePerSecond' ? { amount: round(value), unit: '' } : toShown(stat, value),
    ) as [ReturnType<typeof toShown>, ReturnType<typeof toShown>];
    const more = round(has.amount - had.amount);
    if (more === 0) return undefined;
    return `${more > 0 ? GAINED : LOST}${Math.abs(more)}${has.unit}`;
}

/** The signs of what is gained and lost. The second is as wide as the first, unlike a hyphen. */
export const [GAINED, LOST] = ['+', '−'] as const;

/** A number that an item has before its affixes. Those of a weapon aren't stats of whoever holds it. */
export type BaseStatKey = StatName | 'weaponDamage' | 'attackSpeed' | 'damagePerSecond';

/** One stat of a base item, as its tooltip shows it. */
export interface BaseStatText {
    stat: BaseStatKey;
    /** Its exact name, which is also the keyword that explains it. */
    name: string;
    /** What it is called where there is little room: a resistance goes by its type. */
    label: string;
    value: string;
}

/**
 * The order of the stats of a base item, of which the first that it has is what it is for: speed for shoes,
 * and armor, evasion or barrier for other clothes. Resistances come after all of these.
 */
const BASE_ORDER: readonly StatName[] = [
    'movementSpeed',
    'armor',
    'evasion',
    'barrier',
    'spellPower',
    'attackDamage',
    'health',
    'haste',
    'precision',
    'naturalHealthRecovery',
    'healingPower',
    'thorns',
    'fortitude',
    'naturalResistanceRecovery',
];

const rankBaseStat = (stat: StatName): number => {
    const rank = BASE_ORDER.indexOf(stat);
    const type = HARMFUL_TYPES.findIndex((one) => stat === resistanceOf(one));
    return rank >= 0 ? rank : BASE_ORDER.length + (type >= 0 ? type : HARMFUL_TYPES.length);
};

/**
 * What an item's tooltip shows of its base, without its alignment: its main stat, up to two more, which stand
 * beside it, and any others. A weapon's are its damage, how fast it attacks, also at 100%, so that weapons
 * compare easily, and what both come to in a second. They are as they are in someone's hands, if the weapon there is given.
 */
export function listBaseStats(
    content: Content,
    def: Pick<ItemDef, 'weapon' | 'stats'>,
    weapon: WeaponDef | undefined = def.weapon,
): {
    main?: BaseStatText;
    second?: BaseStatText;
    third?: BaseStatText;
    others: BaseStatText[];
} {
    const others = (Object.entries(def.stats ?? {}) as [StatName, number][])
        .filter(([, value]) => value !== 0)
        .sort(([a], [b]) => rankBaseStat(a) - rankBaseStat(b))
        .map(([stat, value]): BaseStatText => {
            const name = getStatName(content, stat);
            const amount = formatStat(stat, value);
            return {
                stat,
                name,
                label: SHORT_NAMES[stat] ?? name,
                // What the item has. Only what affixes add to that has a plus.
                value: amount.replace('+', ''),
            };
        });
    if (!weapon) {
        const [main, second, ...rest] = others;
        return { ...(main && { main }), ...(second && { second }), others: rest };
    }
    const named = (stat: BaseStatKey, name: string, value: string) => ({
        ...{ stat, name, label: name, value },
    });
    const { min, max } = weapon.damage;
    return {
        main: named('weaponDamage', 'Attack Damage', `${round(min)}–${round(max)}`),
        second: named('attackSpeed', 'Attack Speed', `${Math.round((weapon.speed ?? 1) * 100)}%`),
        third: named(
            'damagePerSecond',
            'Damage per Second',
            `${round(getDamagePerSecond(weapon))}`,
        ),
        others,
    };
}

/**
 * A stat as words of its own, such as `+3 attack damage` or `6% more damage`. Tooltips write what is a
 * keyword in it with capitals.
 */
function describeStat(content: Content, stat: StatName, value: number): string {
    if (MORE_STATS.has(stat)) return `${round(value * 100)}% [[more]] damage`;
    const percent = `${Math.round(value * 100)}%`;

    if (stat === 'evasionCharges')
        return `${formatStat(stat, value)} evasion charge${Math.abs(value) === 1 ? '' : 's'}`;
    if (stat === 'buildUpKept')
        return `${percent} of [[Status Buildup]] beyond full goes into the next one`;
    if (stat === 'strikeOnTarget')
        return `Your [[Lightning]] deals ${percent} [[more]] damage to its target`;
    if (stat === 'strikeNearby')
        return `Your [[Lightning]] deals ${percent} [[more]] damage where it jumps to`;
    if (stat === 'castSlowReduced') return `Skills slow you down ${percent} less`;
    if (stat === 'recentlyLonger')
        return `Your actions count as [[recent|recently]] for ${round(value)} s longer`;
    if (stat === 'stationaryLonger')
        return `You still count as [[stationary]] for ${round(value)} s after you start to move`;
    if (stat === 'fullHealthMargin')
        return `You are on [[full health]] while above ${Math.round((1 - value) * 100)}% health`;
    if (stat === 'lowHealthMargin') {
        const below = (content.words?.lowHealth ?? 0) + value;
        return `You are on [[low health]] while below ${Math.round(below * 100)}% health`;
    }
    const plain = getStatName(content, stat).toLowerCase();
    // The word alone would be any other, as nearly every text has it.
    const name = stat.endsWith('Resistance') || stat === 'health' ? `[[${plain}]]` : plain;
    const amount = formatStat(stat, value);
    return `${value > 0 && !amount.startsWith('+') ? '+' : ''}${amount} ${name}`;
}

/** Lines that say what an amount does, in which it doesn't stand first, read the same with a condition. */
const isSentence = (text: string) => /^[A-Z]/.test(text);

/**
 * A stat that only counts sometimes, such as `Gain +20 precision`, to which the condition is added. It has a plus, as
 * everything that adds to a stat does.
 */
function describeGain(content: Content, stat: StatName, value: number): string {
    const text = describeStat(content, stat, value);
    if (isSentence(text)) return text;
    if (MORE_STATS.has(stat)) return `Deal ${text}`;
    return `${value < 0 ? 'Lose' : 'Gain'} ${text.replace(/^-/, '')}`;
}

/** Each stat on its own. */
const describeStats = (content: Content, line: StatLine) =>
    listStats(line).map(([stat, value]) => describeStat(content, stat, value));

/** What an affix aligns its wearer with, such as `+30% Static Alignment`. */
const describeAlignment = (content: Content, mix: DamageMix) =>
    (Object.entries(mix) as [DamageType, number][])
        .filter(([, share]) => share !== 0)
        .map(
            ([type, share]) =>
                `+${round(share * 100)}% [[${getAlignmentName(getTypeName(content, type))}]]`,
        )
        .join(', ');

/** A line for each stat, in the words around it, see `AffixCondition.text`. */
const describeEach = (content: Content, text: string, line: StatLine, conditional: boolean) =>
    listStats(line).map(([stat, value]) => {
        const gain = describeGain(content, stat, value);
        // After a word such as `Unarmed:`, the sentence goes on.
        const goesOn = !text.startsWith('{stat}');
        const its = goesOn ? `${gain.charAt(0).toLowerCase()}${gain.slice(1)}` : gain;
        return { text: text.replace('{stat}', its), conditional };
    });

/**
 * What an affix makes of its item: its new weak alignment, which stands below its damage too, and a line
 * for each tag and type that others can now ask for.
 */
const describeAlters = (content: Content, { tags, weakType }: Alteration): string[] => [
    ...(weakType === undefined
        ? []
        : [`[[${getWeakAlignmentName(getTypeName(content, weakType))}]]`]),
    ...[...(tags ?? []), ...(weakType === undefined ? [] : [weakType])].map(
        (tag) =>
            `Can have [[${getAskedName(content, tag)}|${getModifiersName(content, tag)}]] modifiers`,
    ),
];

/** The lines of a text, of which the empty ones are left out. */
export const splitLines = (text: string): string[] =>
    text.split('\n').flatMap((line) => (line.trim() === '' ? [] : [line.trim()]));

const AMOUNT = /[+-]?\d+(?:\.\d+)?%?/g;

/**
 * Marks the numbers of a line that go with what its affix rolled, so that they stand out from those that
 * are the same on every item. They are those that differ in `other`, the same line for another roll.
 */
export function stressRolled(line: string, other: string | undefined): string {
    const others = other?.match(AMOUNT) ?? [];
    let index = 0;
    return line.replace(AMOUNT, (amount) => {
        const its = others[index++];
        return its === undefined || its === amount ? amount : `*${amount}*`;
    });
}

/**
 * The lines a rolled affix has in its item's tooltip: what it always adds and what it moves of what the
 * wearer deals, what it adds while its condition holds, after a dodge or against some enemies, what else
 * it does, and last what it makes of the item. The value has the Affix Power that it gets in it already, see `AffixDef.stats`. A line break in any of them starts another. None for an affix that content lacks.
 * The same goes for an implicit, see `ItemDef.implicit`.
 */
export function describeAffix(
    content: Content,
    item: Item,
    { id, value: rolled }: RolledAffix,
    affixPower = 0,
): { text: string; conditional: boolean }[] {
    const def = findWornEffect(content, id);
    if (!def) return [];
    // Amounts on items from before these were rolled in whole numbers have a fraction.
    const value = def.grows ? Math.round(rolled) : rolled;
    const state = readAffixState(def, item, id);
    const always = def.stats ? describeStats(content, def.stats(value, state, affixPower)) : [];
    const alignment = def.types?.(value);
    const { when, afterDodge, against, power = [] } = def;
    // All that it does needs that to hold.
    const isPicky = 'needs' in def;
    const lines = [
        ...power.map((one) => ({
            text: one.text.replace('{power}', `+${round(one.share(value) * 100)}%`),
            conditional: isPicky,
        })),
        ...always.map((text) => ({ text, conditional: isPicky })),
        ...(alignment ? [{ text: describeAlignment(content, alignment), conditional: false }] : []),
        ...(when ? describeEach(content, when.text, when.stats(value, state), true) : []),
        ...(afterDodge
            ? describeEach(content, afterDodge.text, afterDodge.stats(value), false)
            : []),
        ...(against ? describeEach(content, against.text, against.stats(value), false) : []),
        ...(def.describe ? [{ text: def.describe(round(value)), conditional: isPicky }] : []),
        ...(def.alters ? describeAlters(content, def.alters) : []).map((text) => ({
            text,
            conditional: false,
        })),
    ];
    return lines.flatMap(({ text, conditional }) =>
        splitLines(text).map((line) => ({ text: line, conditional })),
    );
}
