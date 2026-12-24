import type { Change, FieldValue, TierValue } from './workshopChanges.ts';
import { STATS_FIELD } from './workshopChanges.ts';

// What the item workshop's changes read as, on its page and in what it sends.

const LABELS: Readonly<Record<string, string>> = {
    name: 'Name',
    effect: 'Effect',
    flavor: 'Flavour',
    'image.alt': 'Picture shows',
    drop: 'Drop weight',
    'weapon.damage.min': 'Least damage',
    'weapon.damage.max': 'Most damage',
    'weapon.speed': 'Attack speed',
    kind: 'Kind',
    family: 'Family',
    rollsOn: 'Rolls on',
    tiers: 'Tiers',
    guaranteed: 'Guaranteed',
    grows: 'Grows with level',
};

/** What a field is called, such as `Drop weight`. Stats go by their name in the code. */
export const getFieldLabel = (field: string): string =>
    LABELS[field] ?? (field.startsWith(STATS_FIELD) ? field.slice(STATS_FIELD.length) : field);

const isTiers = (value: FieldValue): value is readonly TierValue[] =>
    Array.isArray(value) && typeof value[0] === 'object';

/** A value in words, such as `from level 1: 8–12` for tiers. */
export function describeValue(value: FieldValue): string {
    if (value === null || (Array.isArray(value) && value.length === 0)) return 'nothing';
    if (typeof value === 'string') return `“${value}”`;
    if (typeof value === 'boolean') return value ? 'yes' : 'no';
    if (typeof value === 'number') return `${value}`;
    if (!isTiers(value)) return value.join(', ');
    return value
        .map(({ level, min, max }) => `from level ${level}: ${min}${min === max ? '' : `–${max}`}`)
        .join('; ');
}

/** What was, if the change replaces something, and what it asks for. */
export interface ChangeText {
    title: string;
    before?: string;
    after?: string;
}

export function describeChange(change: Change): ChangeText {
    switch (change.type) {
        case 'field':
            return {
                title: getFieldLabel(change.field),
                before: describeValue(change.from),
                after: describeValue(change.to),
            };
        case 'text':
            return {
                title: `Line, for a value of ${change.value} at level ${change.level}`,
                before: describeValue(change.from),
                after: change.to === '' ? 'removed' : describeValue(change.to),
            };
        case 'add': {
            const { about, like, text, fields, does } = change;
            const lines = [
                ...Object.entries(fields)
                    .filter(([, value]) => value !== null && value !== '')
                    .map(([field, value]) => `${getFieldLabel(field)}: ${describeValue(value)}`),
                ...(text ? [`Line: ${describeValue(text)}`] : []),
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
