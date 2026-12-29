import type { AffixDef } from '../sim/affixes.ts';
import { describeRollsOn } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { DamageType, StatName } from '../sim/stats.ts';
import { FLAT_STATS, HARMFUL_TYPES, resistanceOf } from '../sim/stats.ts';
import { listNumbers, readTemplate } from './lineTemplate.ts';
import type {
    AltersValue,
    Change,
    FieldValue,
    ImplicitWords,
    LevelsValue,
    RollsOnValue,
    TierValue,
} from './workshopChanges.ts';
import { STATS_FIELD } from './workshopChanges.ts';

// What the item workshop's changes read as, on its page and in what it sends.

const LABELS: Readonly<Record<string, string>> = {
    name: 'Name',
    effect: 'Effect',
    flavor: 'Flavour',
    'image.alt': 'Picture shows',
    drop: 'Drop weight',
    dropLevels: 'Drops at',
    'weapon.damage.min': 'Least damage',
    'weapon.damage.max': 'Most damage',
    'weapon.speed': 'Attack speed',
    tags: 'Tags',
    description: 'Meaning',
    kind: 'Kind',
    family: 'Family',
    rollsOn: 'Rolls on',
    tiers: 'Tiers',
    guaranteed: 'Guaranteed',
    grows: 'Grows with level',
    shelved: 'Shelved',
    alters: 'Alters its item',
    onlyWhereMarked: 'Only marked',
    isPlainWord: 'Plain word',
};

/** Where the names of stats, tags and items come from. */
export type Names = Pick<
    Content,
    'glossary' | 'damageTypes' | 'itemTags' | 'weaponKinds' | 'items'
>;

const findStat = (field: string): StatName | undefined =>
    field.startsWith(STATS_FIELD) ? (field.slice(STATS_FIELD.length) as StatName) : undefined;

/** What a field is called, such as `Drop weight`, or `Health` for a stat, as tooltips have it. */
export function getFieldLabel(field: string, { glossary, damageTypes }: Names): string {
    const stat = findStat(field);
    if (stat === undefined) return LABELS[field] ?? field;
    const type = HARMFUL_TYPES.find((one) => resistanceOf(one) === stat);
    if (type) return `${damageTypes?.[type].name ?? type} Resistance`;
    return glossary?.[stat]?.name ?? stat;
}

/** Whether the code keeps a field as a share, which people write in percent, such as 0.06 for 6%. */
export function isShare(field: string): boolean {
    const stat = findStat(field);
    if (stat === undefined) return field === 'weapon.speed';
    return !FLAT_STATS.has(stat) && !stat.endsWith('Resistance');
}

/** What it means when a definition leaves a field out, unless that is nothing. */
const UNSAID: Readonly<Record<string, string>> = {
    dropLevels: 'every level',
    'weapon.speed': '100%',
    guaranteed: 'no',
    grows: 'no',
    shelved: 'no',
    onlyWhereMarked: 'no',
    isPlainWord: 'no',
};

/** What it means when a text is empty that everything has. */
const UNNAMED: Readonly<Record<string, string>> = {
    name: 'none yet, so please find one',
    family: 'one of its own',
    description: 'nothing yet',
};

/** A name in the code as words, such as `single wielding` for `singleWielding`. */
export const toWords = (name: string): string =>
    name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();

/** What a tag is called, such as `tarot deck`. One that content doesn't know is called as in the code. */
export const getTagName = ({ itemTags, weaponKinds, damageTypes }: Names, tag: string): string =>
    itemTags?.[tag]?.name ||
    weaponKinds?.[tag]?.name ||
    damageTypes?.[tag as DamageType]?.name.toLowerCase() ||
    toWords(tag);

/** What an affix is called, also while it has no name. */
export const getAffixName = ({ name, kind }: Pick<AffixDef, 'name' | 'kind'>): string =>
    name || `Unnamed ${kind}`;

/** What an affix changes about its item, such as `it becomes supporting, with a weak alignment of fire`. */
export function describeAlters({ tags, weakType }: AltersValue, names: Names): string {
    return [
        tags ? `it becomes ${tags.map((tag) => getTagName(names, tag)).join(' and ')}` : '',
        weakType === undefined
            ? ''
            : `its weak alignment becomes ${names.damageTypes?.[weakType].name ?? weakType}`,
    ]
        .filter(Boolean)
        .join(', ');
}

/** Item levels, of which the last may be open, such as `levels 1–5`. */
export function describeLevels({ from, to }: { from: number; to?: number }): string {
    if (to === undefined) return `level ${from} and up`;
    return from === to ? `level ${from}` : `levels ${from}–${to}`;
}

const isList = (value: FieldValue): value is readonly string[] | readonly TierValue[] =>
    Array.isArray(value);
const isTiers = (value: readonly string[] | readonly TierValue[]): value is readonly TierValue[] =>
    typeof value[0] === 'object';

function describeList(value: readonly string[] | readonly TierValue[], names: Names): string {
    if (value.length === 0) return 'nothing';
    if (!isTiers(value)) return value.map((tag) => getTagName(names, tag)).join(', ');
    return value
        .map(({ level, min, max }) => `from level ${level}: ${min}${min === max ? '' : `–${max}`}`)
        .join('; ');
}

/** What a field holds in words, such as `from level 1: 8–12` for tiers. */
export function describeField(field: string, value: FieldValue, names: Names = {}): string {
    if (value === null) return UNSAID[field] ?? 'nothing';
    if (typeof value === 'string') return value === '' ? (UNNAMED[field] ?? '“”') : `“${value}”`;
    if (typeof value === 'boolean') return value ? 'yes' : 'no';
    if (typeof value === 'number')
        return isShare(field) ? `${Number((value * 100).toFixed(4))}%` : `${value}`;
    if (isList(value)) return describeList(value, names);
    if (field === 'alters') return describeAlters(value as AltersValue, names);
    if (field !== 'rollsOn') return describeLevels(value as LevelsValue);
    const slots = value as RollsOnValue;
    return describeRollsOn(slots, (name) => getTagName(names, name)) || 'nothing';
}

/** What some lines read as for a value, and which numbers in them go with it. */
function describeTemplate(template: string, value: number): string {
    const numbers = listNumbers(template, value);
    const list = (rule: string) =>
        numbers.filter((one) => one.rule === rule).map(({ text }) => text);
    const [rolled, shares, fixed] = ['value', 'share', 'fixed'].map(list);
    const said = [
        rolled?.length ? `${rolled[0]} is what it rolled` : '',
        shares?.length
            ? `${shares.join(' and ')} ${shares.length > 1 ? 'roll' : 'rolls'} along, as that share of ${value}`
            : '',
        fixed?.length ? `${fixed.join(' and ')} ${fixed.length > 1 ? 'are' : 'is'} fixed` : '',
    ].filter(Boolean);
    return `“${readTemplate(template, value)}”${said.length > 0 ? ` (${said.join('; ')})` : ''}`;
}

/** An implicit and what it needs, such as `with 3 pieces: “Gain +20 attack damage”`. */
function describeImplicit(implicit: ImplicitWords | null): string {
    if (!implicit) return 'none';
    const needs = implicit.pieces === 1 ? 'by itself' : `with ${implicit.pieces} pieces`;
    const words = implicit.text.trim();
    return words === '' ? `${needs}, still without words` : `${needs}: “${words}”`;
}

/** The most that something new rolls in its first tier, which its lines are read for. */
function getFirstTop(fields: Readonly<Record<string, FieldValue>>): {
    value: number;
    level: number;
} {
    const [tier] = (fields.tiers ?? []) as readonly TierValue[];
    const { level = 1, max = 0 } = tier ?? {};
    return { value: max, level };
}

/** What was, if the change replaces something, and what it asks for. */
export interface ChangeText {
    title: string;
    before?: string;
    after?: string;
}

export function describeChange(change: Change, names: Names): ChangeText {
    switch (change.type) {
        case 'field':
            return {
                title: getFieldLabel(change.field, names),
                before: describeField(change.field, change.from, names),
                after: describeField(change.field, change.to, names),
            };
        case 'text':
            return {
                title: `Line, for a value of ${change.value} at level ${change.level}`,
                before: describeField('', change.from),
                after: change.text === '' ? 'removed' : describeTemplate(change.text, change.value),
            };
        case 'add': {
            const { about, like, text, fields, does } = change;
            const { value: top, level } = getFirstTop(fields);
            const lines = [
                ...Object.entries(fields)
                    .filter(
                        ([field, value]) => value !== null && (value !== '' || field in UNNAMED),
                    )
                    .map(
                        ([field, value]) =>
                            `${getFieldLabel(field, names)}: ${describeField(field, value, names)}`,
                    ),
                ...(text
                    ? [
                          `Reads, for a value of ${top} at level ${level}: ${describeTemplate(text, top)}`,
                      ]
                    : []),
                ...(does ? [`What it should do: ${does}`] : []),
            ];
            const from = like === undefined ? '' : `, like ${like}`;
            return { title: `New ${about.type}${from}`, after: lines.join('\n') };
        }
        case 'remove':
            return { title: `Remove this ${change.about.type}` };
        case 'implicit':
            return {
                title:
                    change.on === null
                        ? 'Implicit for a piece still to be chosen'
                        : `Implicit of ${names.items?.[change.on]?.name ?? change.on}`,
                before: describeImplicit(change.from),
                after: describeImplicit(change.to),
            };
        case 'note':
            return { title: 'Note', after: change.note };
        case 'picture':
            return { title: 'Draw a new picture', after: change.note };
        case 'drawing': {
            const { run, file, verdict, note } = change;
            const verdicts = { choose: 'Use', reject: 'Reject', comment: 'About' };
            return { title: `${verdicts[verdict]} the drawing ${run}/${file}`, after: note };
        }
    }
}
