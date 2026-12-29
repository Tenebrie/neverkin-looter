import { createWornPicture } from '../client/itemIcon.ts';
import type { NoteSubject, Subject } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import { getChangeKey } from './draft.ts';
import type { Child, Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import type { Workshop } from './workshopState.ts';
import { findAdded, getName, isRemoved, listAbout } from './workshopState.ts';

// What the views of everything that can be changed have in common.

/** What has a list and a page for each one. */
export type ListedType = Exclude<Subject['type'], 'tag' | 'keyword'>;

const VIEWS_OF = { item: 'items', affix: 'affixes', tag: 'tags', keyword: 'keywords' } as const;
export const viewOf = ({ type }: Subject) => VIEWS_OF[type];

export const linkTo = (workshop: Workshop, about: NoteSubject): string =>
    about.type === 'place' || about.type === 'outfit'
        ? workshop.link({ view: about.type === 'place' ? 'balance' : 'outfits', id: about.id })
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
    describe: () => readonly Child[],
    {
        onRemove,
        onDuplicate,
    }: {
        /** Does the removing, where more has to go than what it is about. */
        onRemove?: () => void;
        onDuplicate?: () => void;
    } = {},
): Part {
    const element = make('header', { className: 'detail-heading' });
    return {
        element,
        refresh() {
            const mark = getMark(workshop, about);
            const remove = () => {
                workshop.draft.settle();
                if (mark === 'removed')
                    workshop.draft.remove(getChangeKey({ type: 'remove', about }));
                else if (onRemove) onRemove();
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
                make('h1', {}, getName(workshop, about)),
                make('code', {}, about.id),
                ...describe().map((text) => make('span', { className: 'about' }, text)),
                mark && make('span', { className: 'mark', dataset: { mark } }, mark),
                make(
                    'span',
                    { className: 'actions' },
                    onDuplicate &&
                        make(
                            'button',
                            {
                                ...{ type: 'button', className: 'quiet', onclick: onDuplicate },
                                dataset: { key: 'duplicate' },
                            },
                            'Duplicate',
                        ),
                    make(
                        'button',
                        {
                            ...{ type: 'button', className: 'quiet', onclick: remove },
                            dataset: { key: 'remove' },
                        },
                        label,
                    ),
                ),
            );
        },
    };
}

export const makeSection = (title: string, ...children: readonly (Node | string)[]): HTMLElement =>
    make('section', {}, make('h2', {}, title), ...children);
