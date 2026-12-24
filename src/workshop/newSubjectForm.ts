import type { Fields } from '../net/workshopChanges.ts';
import { isUnique } from '../sim/affixes.ts';
import type { ItemDef } from '../sim/items.ts';
import { groupItems, listAffixes, toTitle } from './catalogue.ts';
import { findDef } from './definitionFields.ts';
import type { Part } from './pageParts.ts';
import { make } from './pageParts.ts';
import type { ListedType } from './subjectParts.ts';
import { viewOf } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { createId } from './workshopState.ts';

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

/** Asks for just enough to have something to edit: the rest is changed on its own page. */
export function createNewSubjectForm(workshop: Workshop, type: ListedType): Part {
    const { base, drafted, draft } = workshop;
    const name = make('input', { type: 'text', name: 'name', required: true, autocomplete: 'off' });
    const does = make('textarea', { name: 'does', rows: 4 });
    const like = make(
        'select',
        { name: 'like' },
        ...groupItems(base).map(({ place, items }) =>
            make(
                'optgroup',
                { label: toTitle(place) },
                ...items
                    .filter(([, def]) => !isUnique(def))
                    .map(([value, def]) => make('option', { value }, def.name)),
            ),
        ),
    );
    const kind = make(
        'select',
        { name: 'kind' },
        ...(['prefix', 'suffix'] as const).map((value) => make('option', { value }, value)),
    );
    const families = [...new Set(listAffixes(drafted.content).map(([, { family }]) => family))];
    const family = make('input', {
        ...{ type: 'text', name: 'family', required: true, autocomplete: 'off' },
        attributes: { list: 'families' },
    });
    const text = make('input', {
        ...{ type: 'text', name: 'text', autocomplete: 'off' },
        placeholder: 'Such as: Gain {value} barrier when you dodge.',
    });
    const rows =
        type === 'item'
            ? [makeRow('Starts like', like)]
            : [
                  makeRow('Kind', kind),
                  makeRow('Family', family),
                  makeRow('Reads as', text),
                  make(
                      'datalist',
                      { id: 'families' },
                      ...families.map((value) => make('option', { value })),
                  ),
              ];
    const element = make(
        'form',
        { className: 'detail new' },
        make('h1', {}, type === 'item' ? 'New base item' : 'New affix'),
        makeRow('Name', name),
        ...rows,
        makeRow('Should do', does),
        make('div', { className: 'field' }, make('span'), make('button', {}, 'Add to the draft')),
    );
    element.onsubmit = (event) => {
        event.preventDefault();
        const isTaken = (id: string) =>
            [base, drafted.content].some((content) => findDef(content, { type, id }) !== undefined);
        const about = { type, id: createId(name.value, isTaken) };
        const def = base.items?.[like.value];
        const change = { type: 'add', about, does: does.value } as const;
        if (type === 'affix') {
            const fields = {
                ...{ name: name.value, kind: kind.value, family: family.value, rollsOn: {} },
                tiers: [{ level: 1, min: 1, max: 1 }],
            };
            draft.set({ ...change, fields, text: text.value });
        } else if (def)
            draft.set({ ...change, like: like.value, fields: copyFields(name.value, def) });
        workshop.go({ view: viewOf(about), id: about.id }, true);
    };
    return { element, refresh() {} };
}
