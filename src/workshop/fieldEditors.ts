import { describeField, getFieldLabel, isShare, toWords } from '../net/workshopChangeText.ts';
import type {
    FieldValue,
    LevelsValue,
    NoteSubject,
    Subject,
    TierValue,
    WeaponsValue,
} from '../net/workshopChanges.ts';
import { canRollOn } from '../sim/affixes.ts';
import { LEVELS, listItems, listWeaponTags, toTitle } from './catalogue.ts';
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
): Part {
    const { workshop, about, field } = options;
    const label = getFieldLabel(field, workshop.base);
    const row = createRow(label, control, () => {
        const before = findBefore(workshop, about, field);
        workshop.draft.settle();
        if (before) setField(workshop, about, field, before.from);
    });
    return {
        element: row.element,
        refresh() {
            const before = findBefore(workshop, about, field);
            row.setBefore(before && describeField(field, before.from));
            update(readShown(options));
        },
    };
}

/** For words. Emptied, a definition that can do without it has none. */
export function createTextField(
    options: FieldOptions & { rows?: number; suggestions?: () => readonly string[] },
): Part {
    const { workshop, about, field, rows = 1, suggestions } = options;
    const label = getFieldLabel(field, workshop.base);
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

/** For a number. Emptied, a definition that can do without it has none. */
export function createNumberField(
    options: FieldOptions & {
        isNeeded?: boolean;
        /** What it is when it isn't said, as it is shown. */
        unsaid?: string;
    },
): Part {
    const { workshop, about, field, isNeeded = false, unsaid = '' } = options;
    const label = getFieldLabel(field, workshop.base);
    // As people write a share, such as 12 for 0.12.
    const factor = isShare(field) ? 100 : 1;
    const input = make('input', { type: 'number', name: field, ariaLabel: label, step: 'any' });
    input.placeholder = unsaid;
    input.oninput = () => {
        const typed = input.valueAsNumber;
        if (Number.isFinite(typed))
            setField(workshop, about, field, Number((typed / factor).toFixed(6)));
        // Half a number, such as a minus sign, isn't one yet.
        else if (!isNeeded && !input.validity.badInput) setField(workshop, about, field, null);
    };
    const control = make('div', { className: 'control number' }, input, isShare(field) ? '%' : '');
    return createFieldRow(options, control, (value) =>
        show(input, typeof value === 'number' ? `${Number((value * factor).toFixed(4))}` : ''),
    );
}

export function createSwitchField(options: FieldOptions): Part {
    const { workshop, about, field } = options;
    const input = make('input', {
        type: 'checkbox',
        name: field,
        ariaLabel: getFieldLabel(field, workshop.base),
    });
    // As the code does, which leaves it out rather than saying no.
    input.onchange = () => setField(workshop, about, field, input.checked ? true : null);
    const control = make('div', { className: 'control' }, input);
    return createFieldRow(options, control, (value) => void (input.checked = value === true));
}

/** Of a few values: one, or as many as one likes with `list`, which may do without any. */
export function createChoiceField(
    options: FieldOptions & {
        getChoices: () => readonly string[];
        list?: 'needed' | 'optional';
        toText?: (choice: string) => string;
    },
): Part {
    const { workshop, about, field, getChoices, list, toText } = options;
    const control = make('div', { className: 'control' });
    return createFieldRow(options, control, (value) => {
        const chosen = Array.isArray(value)
            ? (value as readonly string[])
            : value === null
              ? []
              : [`${value as string}`];
        const choose = (one: string) => {
            workshop.draft.settle();
            if (!list) return setField(workshop, about, field, one);
            const isOut = chosen.includes(one);
            const next = isOut ? chosen.filter((other) => other !== one) : [...chosen, one];
            // Their order means nothing, so the same ones again are no change.
            const from = findBefore(workshop, about, field)?.from;
            const isAsBefore =
                Array.isArray(from) &&
                from.length === next.length &&
                next.every((other) => (from as readonly string[]).includes(other));
            const isNone = next.length === 0 && list === 'optional';
            setField(workshop, about, field, isAsBefore ? from : isNone ? null : next);
        };
        const all = [...new Set([...getChoices(), ...chosen])];
        fill(
            control,
            makeChoices(
                getFieldLabel(field, workshop.base),
                all,
                (one) => chosen.includes(one),
                choose,
                toText,
            ),
        );
    });
}

/** Something to choose from a list, whose first choice is that the definition says nothing. */
const makeOption = (value: string, text: string, isChosen: boolean) =>
    make('option', { value, selected: isChosen }, text);

/** Which weapons an affix rolls on, by a tag that they have or don't have. */
export function createWeaponsField(options: Omit<FieldOptions, 'field'>): Part {
    const all = { ...options, field: 'onWeapons' };
    const { workshop, about } = options;
    const label = getFieldLabel(all.field, workshop.base);
    const select = make('select', { name: all.field, ariaLabel: label });
    select.onchange = () => {
        workshop.draft.settle();
        const [how = '', tag = ''] = select.value.split(' ');
        const rules: Record<string, WeaponsValue> = {
            with: { with: tag },
            without: { without: tag },
        };
        setField(workshop, about, all.field, rules[how] ?? null);
    };
    const control = make('div', { className: 'control' }, select);
    return createFieldRow(all, control, (value) => {
        const rule = value as WeaponsValue | null;
        const chosen = rule && ('with' in rule ? `with ${rule.with}` : `without ${rule.without}`);
        const { content } = workshop.drafted;
        const tags = [
            ...new Set([
                ...listWeaponTags(content),
                ...(chosen === null ? [] : [chosen.replace(/^\w+ /, '')]),
            ]),
        ];
        const makeGroup = (how: string, title: string) =>
            make(
                'optgroup',
                { label: title },
                ...tags.map((tag) =>
                    makeOption(
                        `${how} ${tag}`,
                        `${title} ${toWords(tag)}`,
                        chosen === `${how} ${tag}`,
                    ),
                ),
            );
        fill(
            select,
            makeOption('', 'Any weapon', chosen === null),
            makeGroup('with', 'Only'),
            makeGroup('without', 'All but'),
        );
        // It says nothing about anything that rolls on no weapon.
        const rollsOn = readShown({ ...options, field: 'rollsOn' }) as readonly string[] | null;
        select.disabled =
            rule === null &&
            !listItems(content).some(
                ([, def]) => def.weapon && canRollOn({ rollsOn: rollsOn ?? [] }, def),
            );
    });
}

/** The item levels at which something drops. */
export function createLevelsField(options: Omit<FieldOptions, 'field'>): Part {
    const all = { ...options, field: 'dropLevels' };
    const { workshop, about } = options;
    const from = make('select', { name: 'from', ariaLabel: 'Drops from level' });
    const to = make('select', { name: 'to', ariaLabel: 'Drops up to level' });
    const change = () => {
        workshop.draft.settle();
        const first = Number(from.value);
        const last = to.value === '' ? undefined : Math.max(first, Number(to.value));
        const levels = last === undefined ? { from: first } : { from: first, to: last };
        // From the first on without an end is what it means to say nothing.
        setField(workshop, about, all.field, first === 1 && last === undefined ? null : levels);
    };
    from.onchange = change;
    to.onchange = change;
    const control = make('div', { className: 'control levels' }, 'Levels', from, 'to', to);
    return createFieldRow(all, control, (value) => {
        const { from: first, to: last } = (value ?? { from: 1 }) as LevelsValue;
        fill(from, ...LEVELS.map((level) => makeOption(`${level}`, `${level}`, level === first)));
        fill(
            to,
            ...LEVELS.filter((level) => level >= first).map((level) =>
                makeOption(`${level}`, `${level}`, level === last),
            ),
            makeOption('', 'the highest', last === undefined),
        );
    });
}

/** A row that only says something, which follows from what is edited elsewhere. */
export function createFactRow(label: string, read: () => string): Part {
    const text = make('div', { className: 'fact' });
    const element = make(
        'div',
        { className: 'field' },
        make('span', { className: 'caption' }, label),
        text,
    );
    return { element, refresh: () => void (text.textContent = read()) };
}

/** What a weapon is besides its kind, which skills and affixes can ask for. */
export const createTraitsField = (
    options: Omit<FieldOptions, 'field'> & { getChoices: () => readonly string[] },
): Part =>
    createChoiceField({ ...options, field: 'weapon.tags', list: 'optional', toText: toTitle });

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
            row.setBefore(change && 'nothing');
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
