import type { Subject } from '../net/workshopChanges.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { getPlaces, listAffixes, listItems, listPlaces, toTitle } from './catalogue.ts';
import {
    createAddedFields,
    createChoiceField,
    createNoteField,
    createSwitchField,
    createTextField,
    createTiersField,
    createWeaponsField,
} from './fieldEditors.ts';
import { describeRange } from './itemDetail.ts';
import { createLineEditors } from './lineEditors.ts';
import type { Part } from './pageParts.ts';
import { fill, make } from './pageParts.ts';
import { listItemsWith } from './previewPane.ts';
import { createHeading, makeSection } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { findAdded, findShown, getContentOf } from './workshopState.ts';

/** Everything that can have the affix, by where it is worn. */
function createItemsWith(workshop: Workshop, about: Subject): Part {
    const element = make('div', { className: 'items-with' });
    return {
        element,
        refresh() {
            const content = getContentOf(workshop, about);
            const affix = content.affixes?.[about.id];
            const able = affix ? listItemsWith(content, affix) : [];
            const rows = listPlaces(content).flatMap((place) => {
                const some = able.filter(([, def]) => getPlaces(def).includes(place));
                if (some.length === 0) return [];
                const links = some.map(([id, { name }]) =>
                    make(
                        'a',
                        { href: workshop.link({ view: 'items', id, wanted: [about.id] }) },
                        name,
                    ),
                );
                return [
                    make(
                        'div',
                        { className: 'field' },
                        make('span', { className: 'caption' }, toTitle(place)),
                        make('div', { className: 'links' }, ...links),
                    ),
                ];
            });
            fill(element, ...(rows.length > 0 ? rows : ['Nothing']));
        },
    };
}

/** Everything about one affix, to look at and to edit. */
export function createAffixDetail(workshop: Workshop, about: Subject): Part {
    const options = { workshop, about };
    const listFamilies = () => [
        ...new Set(listAffixes(workshop.drafted.content).map(([, { family }]) => family)),
    ];
    // Whatever affixes roll on in the code, and wherever items are worn.
    const listTargets = () => [
        ...new Set([
            ...listPlaces(workshop.drafted.content),
            ...listAffixes(workshop.base).flatMap(([, { rollsOn }]) => rollsOn),
        ]),
    ];
    const heading = createHeading(workshop, about, () => {
        const affix = findShown(workshop, about) as AffixDef | undefined;
        if (!affix) return [];
        const { level } = workshop.address;
        const count = listItems(workshop.drafted.content).length;
        const able = listItemsWith(getContentOf(workshop, about), affix).length;
        return [
            `Rolls ${describeRange(affix, level)} at level ${level}`,
            `on ${able} of ${count} items`,
        ];
    });
    const isNew = findAdded(workshop, about) !== undefined;
    const words = [
        createTextField({ ...options, field: 'name' }),
        ...(isNew ? createAddedFields(workshop, about) : [createLineEditors(workshop, about)]),
        createNoteField(options),
    ];
    const rules = [
        createChoiceField({
            ...{ ...options, field: 'kind' },
            getChoices: () => ['prefix', 'suffix'],
        }),
        createTextField({ ...options, field: 'family', suggestions: listFamilies }),
        createChoiceField({
            ...{ ...options, field: 'rollsOn', list: 'needed' },
            getChoices: listTargets,
        }),
        createWeaponsField(options),
        createTiersField(options),
        createSwitchField({ ...options, field: 'grows' }),
        createSwitchField({ ...options, field: 'guaranteed' }),
    ];
    const itemsWith = createItemsWith(workshop, about);
    const parts = [heading, ...words, ...rules, itemsWith];
    const element = make(
        'main',
        { className: 'detail' },
        heading.element,
        makeSection('Words', ...words.map((part) => part.element)),
        makeSection('Rules', ...rules.map((part) => part.element)),
        makeSection('Items that can have it', itemsWith.element),
    );
    return { element, refresh: () => parts.forEach((part) => part.refresh()) };
}
