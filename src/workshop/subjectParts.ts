import { createWornPicture } from '../client/itemIcon.ts';
import type { NoteSubject, Subject } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import { getChangeKey } from './draft.ts';
import type { Part } from './pageParts.ts';
import { fill, make } from './pageParts.ts';
import type { Workshop } from './workshopState.ts';
import { findAdded, findShown, isRemoved, listAbout } from './workshopState.ts';

// What the views of items and of affixes have in common.

export const viewOf = ({ type }: Subject) => (type === 'item' ? 'items' : 'affixes');

export const linkTo = (workshop: Workshop, about: NoteSubject): string =>
    about.type === 'place'
        ? workshop.link({ view: 'balance', id: about.id })
        : workshop.link({ view: viewOf(about), id: about.id });

export function makeThumbnail(content: Content, kind: string): HTMLElement {
    const icon = make('span', { className: 'thumbnail' });
    icon.append(createWornPicture(content, kind));
    return icon;
}

/** What the draft does with something, as a mark on its row. */
export function getMark(
    workshop: Workshop,
    about: Subject,
): 'added' | 'removed' | 'edited' | undefined {
    if (findAdded(workshop, about)) return 'added';
    if (isRemoved(workshop, about)) return 'removed';
    return listAbout(workshop, about).length > 0 ? 'edited' : undefined;
}

/** What is open: its name, what the code calls it, and what can be done with it as a whole. */
export function createHeading(
    workshop: Workshop,
    about: Subject,
    describe: () => readonly string[],
): Part {
    const element = make('header', { className: 'detail-heading' });
    return {
        element,
        refresh() {
            const def = findShown(workshop, about);
            const mark = getMark(workshop, about);
            const remove = () => {
                workshop.draft.settle();
                if (mark === 'removed')
                    workshop.draft.remove(getChangeKey({ type: 'remove', about }));
                else if (mark === 'added') {
                    const keys = listAbout(workshop, about).map(({ change }) =>
                        getChangeKey(change),
                    );
                    workshop.draft.remove(...keys);
                    workshop.go({ id: undefined }, true);
                } else workshop.draft.set({ type: 'remove', about });
            };
            const label = mark === 'removed' ? 'Put back' : 'Remove';
            fill(
                element,
                make('h1', {}, def?.name || 'Without a name'),
                make('code', {}, about.id),
                ...describe().map((text) => make('span', { className: 'about' }, text)),
                mark && make('span', { className: 'mark', dataset: { mark } }, mark),
                make(
                    'button',
                    {
                        ...{ type: 'button', className: 'quiet', onclick: remove },
                        dataset: { key: 'remove' },
                    },
                    label,
                ),
            );
        },
    };
}

export const makeSection = (title: string, ...children: readonly (Node | string)[]): HTMLElement =>
    make('section', {}, make('h2', {}, title), ...children);
