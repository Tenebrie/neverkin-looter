import { createAffixDetail } from './affixDetail.ts';
import { groupByFamily, groupItems, listAffixes } from './catalogue.ts';
import { createItemDetail } from './itemDetail.ts';
import { createNewSubjectForm } from './newSubjectForm.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import { createPreviewPane } from './previewPane.ts';
import { createSubjectList } from './subjectList.ts';
import type { ListedType } from './subjectParts.ts';
import { getMark } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { findShown } from './workshopState.ts';

/** The first in the list, which is open when nothing else is. */
const findFirst = ({ base }: Workshop, type: ListedType): string | undefined =>
    type === 'item'
        ? groupItems(base)[0]?.items[0]?.[0]
        : groupByFamily(listAffixes(base))[0]?.members[0]?.[0];

/** All items or all affixes, and next to them the one that is open, with its tooltip. */
export function createBrowserView(workshop: Workshop, type: ListedType): Part {
    const list = createSubjectList(workshop, type);
    const open = make('div', { className: 'open' });
    const element = make('div', { className: 'browser' }, list.element, open);
    let parts: Part[] = [];
    let shown = '';
    const build = (id: string) => {
        const about = { type, id };
        if (id === 'new') parts = [createNewSubjectForm(workshop, type)];
        else if (!findShown(workshop, about)) {
            const text = `There is no ${type} ${id}. It may have been renamed, or was only in a draft.`;
            parts = [{ element: make('p', { className: 'empty' }, text), refresh() {} }];
        } else
            parts = [
                (type === 'item' ? createItemDetail : createAffixDetail)(workshop, about),
                createPreviewPane(workshop, about),
            ];
        fill(open, ...parts.map((part) => part.element));
    };
    return {
        element,
        refresh() {
            list.refresh();
            const id = workshop.address.id ?? findFirst(workshop, type) ?? 'new';
            // Something new has other fields, until the game has it.
            const { within, copy } = workshop.address;
            const key = [
                ...[id, within, copy, getMark(workshop, { type, id }) === 'added'],
                findShown(workshop, { type, id }) !== undefined,
            ].join(' ');
            if (key !== shown) build(id);
            shown = key;
            for (const part of parts) part.refresh();
        },
    };
}
