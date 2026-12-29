import { outfits } from '../content/allOutfits.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import type { DraftedContent } from './applyDraft.ts';
import { findOutfitById } from './catalogue.ts';
import { createOutfitDetail } from './outfitDetail.ts';
import type { MeasuredOutfit } from './outfitMeasures.ts';
import { measureOutfits } from './outfitMeasures.ts';
import { formatLevels } from './outfitParts.ts';
import { createOutfitTable } from './outfitTable.ts';
import { linkTo, makeThumbnail } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { listAbout } from './workshopState.ts';

/** Every outfit by name, to go from one to the next. */
function createOutfitList(workshop: Workshop, measure: () => MeasuredOutfit[]): Part {
    const back = make('a', { className: 'back' }, 'Compare all outfits');
    const rows = make('div', { className: 'rows' });
    const makeRow = ({ id, name, kinds, levels, depth, implicit }: MeasuredOutfit) => {
        const about = { type: 'outfit', id } as const;
        const isEdited = listAbout(workshop, about).length > 0;
        const shown = implicit.on ?? kinds[0];
        const hasNone = implicit.on === null || implicit.text.trim() === '';
        return make(
            'a',
            {
                ...{ className: 'row', href: linkTo(workshop, about) },
                dataset: { key: id, depth: `${depth}`, ...(isEdited && { mark: 'edited' }) },
                attributes: id === workshop.address.id ? { 'aria-current': 'true' } : {},
            },
            shown !== undefined && makeThumbnail(workshop.drafted.content, shown),
            make('span', { className: 'name' }, name),
            make(
                'span',
                { className: 'about' },
                `${hasNone ? 'no implicit · ' : ''}${formatLevels(levels)}`,
            ),
        );
    };
    return {
        element: make('nav', { className: 'list outfit-list' }, back, rows),
        refresh() {
            back.href = workshop.link({ view: 'outfits', id: undefined });
            fill(rows, ...measure().map(makeRow));
        },
    };
}

/** All outfits next to each other, or one of them as a whole. */
export function createOutfitsView(workshop: Workshop): Part {
    const element = make('div');
    let measured: { of: DraftedContent; all: MeasuredOutfit[] } | undefined;
    /** Again only when the draft has changed. */
    const measure = () => {
        const { drafted } = workshop;
        if (measured?.of !== drafted)
            measured = { of: drafted, all: measureOutfits(drafted.content, outfits) };
        return measured.all;
    };
    const build = (id: string | undefined): Part[] => {
        if (id === undefined) return [createOutfitTable(workshop, measure)];
        const list = createOutfitList(workshop, measure);
        if (findOutfitById(id)) return [list, createOutfitDetail(workshop, id, measure)];
        const text = `There is no outfit ${id}. It may have been renamed.`;
        return [list, { element: make('p', { className: 'empty' }, text), refresh() {} }];
    };
    let shown: { id: string | undefined; parts: Part[] } | undefined;
    return {
        element,
        refresh() {
            const { id } = workshop.address;
            if (!shown || shown.id !== id) {
                shown = { id, parts: build(id) };
                element.className = id === undefined ? 'outfits-view' : 'browser';
                fill(element, ...shown.parts.map((part) => part.element));
            }
            for (const part of shown.parts) part.refresh();
        },
    };
}
