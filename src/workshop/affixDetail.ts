import type { Subject } from '../net/workshopChanges.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { listTiers } from '../sim/affixes.ts';
import { findFamily, isOwnFamily } from './affixFamilies.ts';
import { createAltersField } from './altersField.ts';
import { getPlaces, listAffixes, listItems, listPlaces, toTitle } from './catalogue.ts';
import {
    createChoiceField,
    createNoteField,
    createPurposeField,
    createSwitchField,
    createTextField,
    createTiersField,
} from './fieldEditors.ts';
import { describeRange, formatRange } from './itemDetail.ts';
import { createLineEditors } from './lineEditors.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import { listItemsWith } from './previewPane.ts';
import { createRollsOnField } from './rollsOnField.ts';
import { createHeading, makeSection } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { copyAffixes, findAdded, findShown, getContentOf, getName } from './workshopState.ts';

/** Everything that can have the affix, by where it is worn. */
function createItemsWith(workshop: Workshop, about: Subject): Part {
    const element = make('div', { className: 'items-with' });
    return {
        element,
        refresh() {
            const content = getContentOf(workshop, about);
            const able = listItemsWith(content, about.id);
            const rows = listPlaces(content).flatMap((place) => {
                const some = able.filter(({ def }) => getPlaces(def).includes(place));
                if (some.length === 0) return [];
                const links = some.map(({ id, def, through }) => {
                    const wanted = [...through, about.id];
                    const names = through.map((one) =>
                        getName(workshop, { type: 'affix', id: one }),
                    );
                    return make(
                        'a',
                        { href: workshop.link({ view: 'items', id, wanted }) },
                        def.name,
                        names.length > 0 &&
                            make('span', { className: 'about' }, ` with ${names.join(' and ')}`),
                    );
                });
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

/** Says so if an affix is in a family of the other kind, as a family has members of one. */
function createFamilyHint(workshop: Workshop, about: Subject): Part {
    const element = make('p', { className: 'help beside' });
    return {
        element,
        refresh() {
            const affix = findShown(workshop, about) as AffixDef | undefined;
            const others = affix && findFamily(workshop.drafted.content, affix.family)?.members;
            const other = others?.find(([id, { kind }]) => id !== about.id && kind !== affix?.kind);
            element.textContent =
                affix && other
                    ? `${toTitle(affix.family)} has ${other[1].kind === 'prefix' ? 'prefixes' : 'suffixes'}, and a family has members of one kind. Choose ${other[1].kind}, or another family.`
                    : '';
        },
    };
}

/** Everything about one affix, to look at and to edit. */
/** Its tiers, if there are several, such as ` (T1 9–12, T2 7–8)`. */
function describeTiers(affix: AffixDef, level: number): string {
    const tiers = listTiers(affix, level).map(
        (tier, index) => `T${index + 1} ${formatRange(tier)}`,
    );
    return tiers.length > 1 ? ` (${tiers.join(', ')})` : '';
}

export function createAffixDetail(workshop: Workshop, about: Subject): Part {
    const options = { workshop, about };
    const listFamilies = () => [
        ...new Set(
            listAffixes(workshop.drafted.content)
                .map(([, { family }]) => family)
                .filter((family) => !isOwnFamily(family)),
        ),
    ];
    const describe = () => {
        const affix = findShown(workshop, about) as AffixDef | undefined;
        if (!affix) return [];
        const { level } = workshop.address;
        const count = listItems(workshop.drafted.content).length;
        const able = listItemsWith(getContentOf(workshop, about), about.id).length;
        if (affix.shelved) return ['Shelved, so nothing rolls it'];
        return [
            `Rolls ${describeRange(affix, level)} at level ${level}${describeTiers(affix, level)}`,
            `on ${able} of ${count} items`,
        ];
    };
    const onDuplicate = () => {
        const [id] = copyAffixes(workshop, [about.id]);
        workshop.go({ id });
    };
    const heading = createHeading(workshop, about, describe, { onDuplicate });
    const isNew = findAdded(workshop, about) !== undefined;
    const words = [
        createTextField({
            ...{ ...options, field: 'name' },
            placeholder: 'Leave it empty to have one found for it',
        }),
        createLineEditors(workshop, about),
        ...(isNew ? [createPurposeField(workshop, about)] : []),
        createNoteField(options),
    ];
    const rules = [
        createChoiceField({
            ...{ ...options, field: 'kind' },
            choices: ['prefix', 'suffix'],
        }),
        createTextField({
            ...{ ...options, field: 'family', suggestions: listFamilies },
            placeholder: 'Leave it empty for one of its own',
        }),
        createFamilyHint(workshop, about),
        createRollsOnField(options),
        createTiersField(options),
        createSwitchField({
            ...{ ...options, field: 'grows' },
            hint: 'What it rolls is an amount, which is more on an item of a higher level',
        }),
        createSwitchField({
            ...{ ...options, field: 'guaranteed' },
            hint: 'Whatever can have it always has one of its family',
        }),
        createAltersField(options),
        createSwitchField({
            ...{ ...options, field: 'shelved' },
            hint: 'Nothing rolls it. It stays in the code, and on items that have it',
        }),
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
