import { describeField, getFieldLabel, getTagName, isShare } from '../net/workshopChangeText.ts';
import type {
    FieldValue,
    LevelsValue,
    NoteSubject,
    Subject,
    TierValue,
} from '../net/workshopChanges.ts';
import { getWeaponTags } from '../sim/itemTags.ts';
import type { ItemDef } from '../sim/items.ts';
import { isOwnFamily } from './affixFamilies.ts';
import { LEVELS } from './catalogue.ts';
import { readField } from './definitionFields.ts';
import { getChangeKey } from './draft.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeChoices } from '../workshopKit/pageParts.ts';
import { listOwnTags } from './tagCatalogue.ts';
import type { Workshop } from './workshopState.ts';
import { findAdded, findBefore, findShown, getNames, setField } from './workshopState.ts';

// Rows that edit something: what it is called, the field, and what was there before an edit.

/** A row whose value and earlier value the caller keeps up to date. */
export function createRow(label: string, control: HTMLElement, onRevert: () => void) {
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
export function show(field: Field, text: string): void {
    if (document.activeElement !== field && field.value !== text) field.value = text;
}

export interface FieldOptions {
    workshop: Workshop;
    about: Subject;
    field: string;
}

export const readShown = ({ workshop, about, field }: FieldOptions): FieldValue => {
    const def = findShown(workshop, about);
    const value = def ? readField(def, field) : null;
    // What sets it apart from the others without one is nothing to edit.
    return field === 'family' && typeof value === 'string' && isOwnFamily(value) ? '' : value;
};

/** A row for one field, whose control `create` makes and `update` shows a value in. */
export function createFieldRow(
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
            row.setBefore(before && describeField(field, before.from, getNames(workshop)));
            update(readShown(options));
        },
    };
}

/** For words. Emptied, a definition that can do without it has none. */
export function createTextField(
    options: FieldOptions & {
        rows?: number;
        placeholder?: string;
        suggestions?: () => readonly string[];
    },
): Part {
    const { workshop, about, field, rows = 1, placeholder = '', suggestions } = options;
    const label = getFieldLabel(field, workshop.base);
    const isNeeded = ['name', 'family', 'description'].includes(field);
    const names = { name: field, ariaLabel: label, autocomplete: 'off', placeholder } as const;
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

/** For yes or no, with what yes means beside it. */
export function createSwitchField(options: FieldOptions & { hint?: string }): Part {
    const { workshop, about, field, hint } = options;
    const input = make('input', {
        type: 'checkbox',
        name: field,
        ariaLabel: getFieldLabel(field, workshop.base),
    });
    // As the code does, which leaves it out rather than saying no.
    input.onchange = () => setField(workshop, about, field, input.checked ? true : null);
    const control = make(
        'label',
        { className: 'control switch' },
        input,
        hint !== undefined && make('span', { className: 'about' }, hint),
    );
    return createFieldRow(options, control, (value) => void (input.checked = value === true));
}

/** One of a few values. */
export function createChoiceField(options: FieldOptions & { choices: readonly string[] }): Part {
    const { workshop, about, field, choices } = options;
    const label = getFieldLabel(field, workshop.base);
    const control = make('div', { className: 'control' });
    return createFieldRow(options, control, (value) => {
        const choose = (one: string) => {
            workshop.draft.settle();
            setField(workshop, about, field, one);
        };
        fill(
            control,
            makeChoices(label, choices, (one) => one === value, choose),
        );
    });
}

/** What an item is, for skills and affixes to ask for: the tags it was given, and what its weapon says. */
export function createTagsField(options: Omit<FieldOptions, 'field'>): Part {
    const all = { ...options, field: 'tags' };
    const { workshop, about } = options;
    const control = make('div', { className: 'control tags' });
    return createFieldRow(all, control, (value) => {
        const { content } = workshop.drafted;
        const chosen = (value ?? []) as readonly string[];
        const choose = (one: string) => {
            workshop.draft.settle();
            const next = chosen.includes(one)
                ? chosen.filter((other) => other !== one)
                : [...chosen, one];
            setField(workshop, about, all.field, next.length > 0 ? next : null);
        };
        const getName = (tag: string) => getTagName(content, tag);
        const fromWeapon = getWeaponTags((findShown(workshop, about) ?? {}) as Partial<ItemDef>);
        fill(
            control,
            makeChoices(
                getFieldLabel(all.field, workshop.base),
                // One that was removed since is here to be taken off.
                [...new Set([...listOwnTags(content), ...chosen])],
                (one) => chosen.includes(one),
                choose,
                getName,
            ),
            fromWeapon.length > 0 &&
                make(
                    'span',
                    { className: 'about' },
                    `and from the weapon: ${fromWeapon.map(getName).join(', ')}`,
                ),
            make(
                'a',
                {
                    className: 'about',
                    href: workshop.link({ view: 'tags', id: undefined }),
                    dataset: { key: 'edit tags' },
                },
                'Edit tags',
            ),
        );
    });
}

/** Something to choose from a list, whose first choice is that the definition says nothing. */
const makeOption = (value: string, text: string, isChosen: boolean) =>
    make('option', { value, selected: isChosen }, text);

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

/** What something new should do, in words. */
export function createPurposeField(workshop: Workshop, about: Subject): Part {
    const input = make('textarea', {
        ...{ name: 'does', rows: 3, ariaLabel: 'Should do' },
        placeholder: 'What it does, in words',
    });
    input.oninput = () => {
        const added = findAdded(workshop, about);
        if (added) workshop.draft.set({ ...added, does: input.value });
    };
    const control = make('div', { className: 'control' }, input);
    const { element } = createRow('Should do', control, () => {});
    return { element, refresh: () => show(input, findAdded(workshop, about)?.does ?? '') };
}
