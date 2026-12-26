import { editTemplate } from '../net/lineTemplate.ts';
import type { Fields } from '../net/workshopChanges.ts';
import { getAffixName } from '../net/workshopChangeText.ts';
import type { AffixKind } from '../sim/affixes.ts';
import { isUnique } from '../sim/affixes.ts';
import type { ItemDef } from '../sim/items.ts';
import { findFamily, isOwnFamily } from './affixFamilies.ts';
import { groupItems, listAffixes, toTitle } from './catalogue.ts';
import { findDef, isSameValue } from './definitionFields.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { make } from '../workshopKit/pageParts.ts';
import type { ListedType } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { copyAffixes, createId } from './workshopState.ts';

const makeRow = (label: string, field: HTMLElement) =>
    make('label', { className: 'field' }, make('span', { className: 'caption' }, label), field);

/** What a new base starts from. Nothing of a unique's story. */
const copyFields = (
    name: string,
    { stats = {}, weapon, tags, drop = 1, dropLevels }: ItemDef,
): Fields => ({
    ...{ name, drop },
    ...(dropLevels && { dropLevels }),
    ...(tags && { tags }),
    ...Object.fromEntries(Object.entries(stats).map(([stat, value]) => [`stats.${stat}`, value])),
    ...(weapon && {
        'weapon.damage.min': weapon.damage.min,
        'weapon.damage.max': weapon.damage.max,
        ...(weapon.speed !== undefined && { 'weapon.speed': weapon.speed }),
    }),
});

const makeForm = (title: string, submit: string, ...rows: readonly HTMLElement[]) =>
    make(
        'form',
        { className: 'detail new' },
        make('h1', {}, title),
        ...rows,
        make('div', { className: 'field' }, make('span'), make('button', {}, submit)),
    );
const makePurpose = () => make('textarea', { name: 'does', rows: 4 });
/** Under the field that it is about. */
const makeHint = () => make('p', { className: 'help beside' });
/** Nothing is set to start in or copied from any more. */
const OPENED = { within: '', copy: '' } as const;

/** For an item: what it is called, and which one it starts as, of a place if that is known. */
function createNewItemForm(workshop: Workshop): HTMLElement {
    const { base, drafted, draft, address } = workshop;
    const name = make('input', { type: 'text', name: 'name', required: true, autocomplete: 'off' });
    const does = makePurpose();
    const groups = groupItems(base).filter(({ place }) =>
        address.within === '' ? true : place === address.within,
    );
    const like = make(
        'select',
        { name: 'like' },
        ...groups.map(({ place, items }) =>
            make(
                'optgroup',
                { label: toTitle(place) },
                ...items
                    .filter(([, def]) => !isUnique(def))
                    .map(([value, def]) => make('option', { value }, def.name)),
            ),
        ),
    );
    const title =
        address.within === '' ? 'New base item' : `New base for ${toTitle(address.within)}`;
    const element = makeForm(
        title,
        'Add to the draft',
        makeRow('Name', name),
        makeRow('Starts like', like),
        makeRow('Should do', does),
    );
    element.onsubmit = (event) => {
        event.preventDefault();
        const def = base.items?.[like.value];
        if (!def) return;
        const isTaken = (id: string) =>
            [base, drafted.content].some((content) => findDef(content, { type: 'item', id }));
        const about = { type: 'item', id: createId(name.value, isTaken) } as const;
        const fields = copyFields(name.value, def);
        draft.set({ type: 'add', about, like: like.value, fields, does: does.value });
        workshop.go({ ...OPENED, id: about.id }, true);
    };
    return element;
}

/** For an affix: how it reads and what it rolls, and which family it is in, if it is in any. */
function createNewAffixForm(workshop: Workshop): HTMLElement {
    const { base, drafted, draft, address } = workshop;
    const { content } = drafted;
    const name = make('input', {
        ...{ type: 'text', name: 'name', autocomplete: 'off' },
        placeholder: 'Leave it empty to have one found for it',
    });
    const kind = make(
        'select',
        { name: 'kind' },
        ...(['prefix', 'suffix'] as const).map((value) => make('option', { value }, value)),
    );
    const families = [...new Set(listAffixes(content).map(([, { family }]) => family))];
    const family = make('input', {
        ...{ type: 'text', name: 'family', autocomplete: 'off', value: address.within },
        placeholder: 'Leave it empty for one of its own',
        attributes: { list: 'families' },
    });
    const hint = makeHint();
    const lines = make('textarea', {
        ...{ name: 'text', rows: 3 },
        placeholder: 'As it reads at the most, such as: Gain 12 barrier when you dodge.',
    });
    const makeNumber = (label: string) =>
        make('input', {
            type: 'number',
            name: label,
            ariaLabel: label,
            value: '1',
            required: true,
        });
    const [least, most] = [makeNumber('Rolls at least'), makeNumber('Rolls at most')];
    const does = makePurpose();
    // A family has members of one kind, so choosing one chooses that too.
    const followFamily = () => {
        const found = findFamily(content, family.value);
        const its = found?.members[0]?.[1].kind;
        if (its) kind.value = its;
        kind.disabled = its !== undefined;
        hint.textContent = found
            ? `With ${found.members.map(([, affix]) => getAffixName(affix)).join(', ')}, which are all ${its === 'prefix' ? 'prefixes' : 'suffixes'}.`
            : family.value.trim() === ''
              ? ''
              : 'A new family.';
    };
    family.oninput = followFamily;
    followFamily();
    const title = address.within === '' ? 'New affix' : `New affix in ${toTitle(address.within)}`;
    const element = makeForm(
        title,
        'Add to the draft',
        makeRow('Name', name),
        makeRow('Family', family),
        hint,
        makeRow('Kind', kind),
        makeRow('Reads as', lines),
        make(
            'div',
            { className: 'field' },
            make('span', { className: 'caption' }, 'Rolls'),
            make('div', { className: 'control number' }, least, 'to', most, 'on level 1'),
        ),
        makeRow('Should do', does),
        make(
            'datalist',
            { id: 'families' },
            ...families
                .filter((value) => !isOwnFamily(value))
                .map((value) => make('option', { value })),
        ),
    );
    element.onsubmit = (event) => {
        event.preventDefault();
        const isTaken = (id: string) =>
            [base, drafted.content].some((one) => findDef(one, { type: 'affix', id }));
        const its = kind.value as AffixKind;
        const id = createId(getAffixName({ name: name.value.trim(), kind: its }), isTaken);
        const [min, max] = [least.valueAsNumber, most.valueAsNumber];
        // Where all of its family roll, as that is what most families have in common.
        const others = findFamily(content, family.value)?.members ?? [];
        const [first] = others;
        const isShared = others.every(
            ([, { rollsOn }]) => first && isSameValue(rollsOn, first[1].rollsOn),
        );
        draft.set({
            ...{ type: 'add', about: { type: 'affix', id }, does: does.value },
            fields: {
                ...{ name: name.value.trim(), kind: its, family: family.value.trim() },
                rollsOn: first && isShared ? first[1].rollsOn : {},
                tiers: [{ level: 1, min: Math.min(min, max), max }],
            },
            text: editTemplate('', lines.value, max),
        });
        workshop.go({ ...OPENED, id }, true);
    };
    return element;
}

/** For a copy of a whole family: what that is called. */
function createFamilyCopyForm(workshop: Workshop, copied: string): HTMLElement {
    const { content } = workshop.drafted;
    const members = findFamily(content, copied)?.members ?? [];
    const family = make('input', {
        ...{ type: 'text', name: 'family', autocomplete: 'off', required: true },
    });
    const hint = makeHint();
    family.oninput = () => {
        const isTaken = findFamily(content, family.value) !== undefined;
        hint.textContent = isTaken ? 'There is a family of that name already.' : '';
        family.setCustomValidity(
            isTaken || family.value.trim() === '' ? 'It needs a name that no family has' : '',
        );
    };
    const names = members.map(([, affix]) => getAffixName(affix)).join(', ');
    const element = makeForm(
        `Duplicate the family ${toTitle(copied)}`,
        `Add ${members.length} to the draft`,
        makeRow('New family', family),
        hint,
        make('p', { className: 'help beside' }, `Copies of ${names}, still without names.`),
    );
    element.onsubmit = (event) => {
        event.preventDefault();
        const ids = members.map(([id]) => id);
        const [id] = copyAffixes(workshop, ids, family.value.trim());
        workshop.go({ ...OPENED, id }, true);
    };
    return element;
}

/** Asks for just enough to have something to edit: the rest is changed on its own page. */
export function createNewSubjectForm(workshop: Workshop, type: ListedType): Part {
    const { copy } = workshop.address;
    const element =
        type === 'item'
            ? createNewItemForm(workshop)
            : copy === ''
              ? createNewAffixForm(workshop)
              : createFamilyCopyForm(workshop, copy);
    return { element, refresh() {} };
}
