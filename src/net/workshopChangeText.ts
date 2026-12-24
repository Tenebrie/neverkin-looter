import { describeRollsOn } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { StatName } from '../sim/stats.ts';
import { DAMAGE_TYPES, FLAT_STATS, resistanceOf } from '../sim/stats.ts';
import type {
    Change,
    FieldValue,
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
};

/** Where the names of stats and tags come from. */
export type Names = Pick<Content, 'glossary' | 'damageTypes' | 'itemTags' | 'weaponKinds'>;

const findStat = (field: string): StatName | undefined =>
    field.startsWith(STATS_FIELD) ? (field.slice(STATS_FIELD.length) as StatName) : undefined;

/** What a field is called, such as `Drop weight`, or `Health` for a stat, as tooltips have it. */
export function getFieldLabel(field: string, { glossary, damageTypes }: Names): string {
    const stat = findStat(field);
    if (stat === undefined) return LABELS[field] ?? field;
    const type = DAMAGE_TYPES.find((one) => resistanceOf(one) === stat);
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
};

/** A name in the code as words, such as `single wielding` for `singleWielding`. */
export const toWords = (name: string): string =>
    name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();

/** What a tag is called, such as `tarot deck`. One that content doesn't know is called as in the code. */
export const getTagName = ({ itemTags, weaponKinds }: Names, tag: string): string =>
    itemTags?.[tag]?.name || weaponKinds?.[tag] || toWords(tag);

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
    if (typeof value === 'string') return `“${value}”`;
    if (typeof value === 'boolean') return value ? 'yes' : 'no';
    if (typeof value === 'number')
        return isShare(field) ? `${Number((value * 100).toFixed(4))}%` : `${value}`;
    if (isList(value)) return describeList(value, names);
    if (field !== 'rollsOn') return describeLevels(value as LevelsValue);
    const slots = value as RollsOnValue;
    return describeRollsOn(slots, (name) => getTagName(names, name)) || 'nothing';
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
                after: change.to === '' ? 'removed' : describeField('', change.to),
            };
        case 'add': {
            const { about, like, text, fields, does } = change;
            const lines = [
                ...Object.entries(fields)
                    .filter(([, value]) => value !== null && value !== '')
                    .map(
                        ([field, value]) =>
                            `${getFieldLabel(field, names)}: ${describeField(field, value, names)}`,
                    ),
                ...(text ? [`Line: ${describeField('', text)}`] : []),
                ...(does ? [`What it should do: ${does}`] : []),
            ];
            const from = like === undefined ? '' : `, like ${like}`;
            return { title: `New ${about.type}${from}`, after: lines.join('\n') };
        }
        case 'remove':
            return { title: `Remove this ${change.about.type}` };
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
