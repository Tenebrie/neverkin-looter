import { getStatName } from '../client/statText.ts';
import { describeValue, getFieldLabel } from '../net/workshopChangeText.ts';
import type { FieldValue, NoteSubject, Subject, TierValue } from '../net/workshopChanges.ts';
import { STATS_FIELD } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import type { StatName } from '../sim/stats.ts';
import { FLAT_STATS } from '../sim/stats.ts';
import { readField } from './definitionFields.ts';
import { getChangeKey } from './draft.ts';
import type { Part } from './pageParts.ts';
import { fill, make, makeChoices } from './pageParts.ts';
import type { Workshop } from './workshopState.ts';
import { findAdded, findBefore, findShown, setField } from './workshopState.ts';

// Rows that edit something: what it is called, the field, and what was there before an edit.

/** A row whose value and earlier value the caller keeps up to date. */
function createRow(label: string, control: HTMLElement, onRevert: () => void) {
    const was = make('div', { className: 'was' });
    const element = make(
        'div',
        { className: 'field' },
        make('span', { className: 'caption' }, label),
        control,
        was,
    );
    return {
        element,
        /** Shows what it was, or nothing if it is as in the game. */
        setBefore(before: string | undefined) {
            element.toggleAttribute('data-edited', before !== undefined);
            const text = before ?? '';
            if (before === undefined) fill(was);
            else if (was.dataset.text !== text || !was.hasChildNodes())
                fill(
                    was,
                    make(
                        'button',
                        {
                            ...{ type: 'button', className: 'quiet', onclick: onRevert },
                            attributes: { 'aria-label': `Undo ${label}` },
                        },
                        'Undo',
                    ),
                    make('span', {}, `was ${text}`),
                );
            was.dataset.text = text;
        },
    };
}

type Field = HTMLInputElement | HTMLTextAreaElement;

/** Leaves what is being typed alone, also where it can't be read as a number yet. */
function show(field: Field, text: string): void {
    if (document.activeElement !== field && field.value !== text) field.value = text;
}

interface FieldOptions {
    workshop: Workshop;
    about: Subject;
    field: string;
}

const readShown = ({ workshop, about, field }: FieldOptions): FieldValue => {
    const def = findShown(workshop, about);
    return def ? readField(def, field) : null;
};

/** A row for one field, whose control `create` makes and `update` shows a value in. */
function createFieldRow(
    options: FieldOptions,
    control: HTMLElement,
    update: (value: FieldValue) => void,
    { label = getFieldLabel(options.field), toText = describeValue } = {},
): Part {
    const { workshop, about, field } = options;
    const row = createRow(label, control, () => {
        const before = findBefore(workshop, about, field);
        workshop.draft.settle();
        if (before) setField(workshop, about, field, before.from);
    });
    return {
        element: row.element,
        refresh() {
            const before = findBefore(workshop, about, field);
            row.setBefore(before && toText(before.from));
            update(readShown(options));
        },
    };
}

/** For words. Emptied, a definition that can do without it has none. */
export function createTextField(
    options: FieldOptions & { rows?: number; suggestions?: () => readonly string[] },
): Part {
    const { workshop, about, field, rows = 1, suggestions } = options;
    const label = getFieldLabel(field);
    const isNeeded = field === 'name' || field === 'family';
    const names = { name: field, ariaLabel: label, autocomplete: 'off' } as const;
    const input: Field =
        rows > 1 ? make('textarea', { ...names, rows }) : make('input', { ...names, type: 'text' });
    input.oninput = () =>
        setField(workshop, about, field, input.value === '' && !isNeeded ? null : input.value);
    const list = suggestions && make('datalist', { id: `${field}-choices` });
    if (list) input.setAttribute('list', list.id);
    const control = make('div', { className: 'control' }, input, list);
    return createFieldRow(options, control, (value) => {
        show(input, typeof value === 'string' ? value : '');
        if (list)
            fill(list, ...(suggestions?.() ?? []).map((one) => make('option', { value: one })));
    });
}

/** How people write a number that the code keeps as a share, such as 12 for 0.12. */
interface Unit {
    text: string;
    factor: number;
}
const PLAIN: Unit = { text: '', factor: 1 };
const PERCENT: Unit = { text: '%', factor: 100 };

const toShown = (value: number, { factor }: Unit) => Number((value * factor).toFixed(4));

/** For a number. Emptied, a definition that can do without it has none. */
export function createNumberField(
    options: FieldOptions & {
        unit?: Unit;
        label?: string;
        isNeeded?: boolean;
        /** What it is when it isn't said, as it is shown. */
        unsaid?: string;
    },
): Part {
    const { workshop, about, field, unit = PLAIN, isNeeded = false, unsaid = '' } = options;
    const label = options.label ?? getFieldLabel(field);
    const input = make('input', { type: 'number', name: field, ariaLabel: label, step: 'any' });
    input.placeholder = unsaid;
    input.oninput = () => {
        const typed = input.valueAsNumber;
        if (Number.isFinite(typed))
            setField(workshop, about, field, Number((typed / unit.factor).toFixed(6)));
        // Half a number, such as a minus sign, isn't one yet.
        else if (!isNeeded && !input.validity.badInput) setField(workshop, about, field, null);
    };
    const control = make('div', { className: 'control number' }, input, unit.text);
    const toText = (value: FieldValue) =>
        typeof value === 'number' ? `${toShown(value, unit)}${unit.text}` : describeValue(value);
    return createFieldRow(
        options,
        control,
        (value) => show(input, typeof value === 'number' ? `${toShown(value, unit)}` : ''),
        { label, toText },
    );
}

export const createSpeedField = (options: FieldOptions): Part =>
    createNumberField({ ...options, unit: PERCENT, unsaid: '100' });

export const createStatField = (options: FieldOptions & { content: Content }): Part => {
    const stat = options.field.slice(STATS_FIELD.length) as StatName;
    const isPlain = FLAT_STATS.has(stat) || stat.endsWith('Resistance');
    return createNumberField({
        ...options,
        label: getStatName(options.content, stat),
        unit: isPlain ? PLAIN : PERCENT,
    });
};

export function createSwitchField(options: FieldOptions): Part {
    const { workshop, about, field } = options;
    const input = make('input', { type: 'checkbox', name: field, ariaLabel: getFieldLabel(field) });
    // As the code does, which leaves it out rather than saying no.
    input.onchange = () => setField(workshop, about, field, input.checked ? true : null);
    const control = make('div', { className: 'control' }, input);
    return createFieldRow(options, control, (value) => void (input.checked = value === true));
}

/** Of a few values: one, or as many as one likes with `isList`. */
export function createChoiceField(
    options: FieldOptions & { getChoices: () => readonly string[]; isList?: boolean },
): Part {
    const { workshop, about, field, getChoices, isList = false } = options;
    const control = make('div', { className: 'control' });
    return createFieldRow(options, control, (value) => {
        const chosen = Array.isArray(value) ? (value as readonly string[]) : [`${value as string}`];
        const choose = (one: string) => {
            workshop.draft.settle();
            if (!isList) return setField(workshop, about, field, one);
            const isOut = chosen.includes(one);
            const next = isOut ? chosen.filter((other) => other !== one) : [...chosen, one];
            // Their order means nothing, so the same ones again are no change.
            const from = findBefore(workshop, about, field)?.from;
            const isAsBefore =
                Array.isArray(from) &&
                from.length === next.length &&
                next.every((other) => (from as readonly string[]).includes(other));
            setField(workshop, about, field, isAsBefore ? from : next);
        };
        const all = [...new Set([...getChoices(), ...chosen])];
        fill(
            control,
            makeChoices(getFieldLabel(field), all, (one) => chosen.includes(one), choose),
        );
    });
}

/** The tiers of an affix, a line for each. */
export function createTiersField(options: Omit<FieldOptions, 'field'>): Part {
    const all = { ...options, field: 'tiers' };
    const { workshop, about } = options;
    const control = make('div', { className: 'control tiers' });
    const inputs: HTMLInputElement[] = [];
    const read = () => (readShown(all) ?? []) as readonly TierValue[];
    const set = (tiers: readonly TierValue[]) => setField(workshop, about, 'tiers', tiers);
    const build = (count: number) => {
        inputs.length = 0;
        const rows = Array.from({ length: count }, (_, index) => {
            const cells = (['level', 'min', 'max'] as const).map((name) => {
                const input = make('input', {
                    type: 'number',
                    ariaLabel: `Tier ${index + 1}, ${name}`,
                    dataset: { key: `tier ${index} ${name}` },
                });
                input.oninput = () => {
                    const typed = input.valueAsNumber;
                    if (Number.isFinite(typed))
                        set(
                            read().map((tier, at) =>
                                at === index ? { ...tier, [name]: typed } : tier,
                            ),
                        );
                };
                inputs.push(input);
                return make(
                    'label',
                    {},
                    { level: 'From level', min: 'rolls', max: 'to' }[name],
                    input,
                );
            });
            const remove = make(
                'button',
                {
                    ...{ type: 'button', className: 'quiet', disabled: count === 1 },
                    ariaLabel: `Remove tier ${index + 1}`,
                    onclick() {
                        workshop.draft.settle();
                        set(read().filter((_, at) => at !== index));
                    },
                },
                '×',
            );
            return make('div', { className: 'tier' }, ...cells, remove);
        });
        const add = make(
            'button',
            {
                ...{ type: 'button', className: 'quiet', dataset: { key: 'add tier' } },
                onclick() {
                    workshop.draft.settle();
                    const last = read().at(-1) ?? { level: 0, min: 1, max: 1 };
                    set([...read(), { ...last, level: last.level + 1 }]);
                },
            },
            'Add a tier',
        );
        fill(control, ...rows, add);
    };
    return createFieldRow(all, control, () => {
        const tiers = read();
        if (inputs.length !== tiers.length * 3 || !control.hasChildNodes()) build(tiers.length);
        for (const [index, { level, min, max }] of tiers.entries())
            for (const [at, value] of [level, min, max].entries()) {
                const input = inputs[index * 3 + at];
                if (input) show(input, `${value}`);
            }
    });
}

/** A note on anything, which goes along with what is sent. */
export function createNoteField({
    workshop,
    about,
}: {
    workshop: Workshop;
    about: NoteSubject;
}): Part {
    const input = make('textarea', {
        ...{ rows: 2, name: 'note', ariaLabel: 'Note' },
        placeholder: 'Anything to say about it, for whoever changes the code',
    });
    input.oninput = () => workshop.draft.set({ type: 'note', about, note: input.value });
    const key = getChangeKey({ type: 'note', about, note: '' });
    const row = createRow('Note', make('div', { className: 'control' }, input), () => {
        workshop.draft.settle();
        workshop.draft.remove(key);
    });
    return {
        element: row.element,
        refresh() {
            const change = workshop.draft.find(key)?.change;
            row.setBefore(change && describeValue(null));
            show(input, change?.type === 'note' ? change.note : '');
        },
    };
}

/** What something new should do, in words, and the line that an affix has for it. */
export function createAddedFields(workshop: Workshop, about: Subject): Part[] {
    const createWords = (
        name: 'does' | 'text',
        label: string,
        rows: number,
        placeholder: string,
    ): Part => {
        const input = make('textarea', { name, rows, ariaLabel: label, placeholder });
        input.oninput = () => {
            const added = findAdded(workshop, about);
            if (added) workshop.draft.set({ ...added, [name]: input.value });
        };
        const { element } = createRow(
            label,
            make('div', { className: 'control' }, input),
            () => {},
        );
        return { element, refresh: () => show(input, findAdded(workshop, about)?.[name] ?? '') };
    };
    const does = createWords('does', 'Should do', 3, 'What it does, in words');
    if (about.type === 'item') return [does];
    const hint = 'Such as: Gain {value} barrier when you dodge.';
    return [createWords('text', 'Line', 2, hint), does];
}
