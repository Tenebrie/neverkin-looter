import { getStatName } from '../client/statText.ts';
import { describeLevels } from '../net/workshopChangeText.ts';
import type { ClassBodyDef } from '../sim/content.ts';
import type { StatLine, StatName } from '../sim/stats.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import { findOutfitById } from './catalogue.ts';
import { createNoteField } from './fieldEditors.ts';
import { createImplicitFields } from './implicitFields.ts';
import { getStatWorth } from './itemMeasures.ts';
import type { MeasuredOutfit, WornPiece } from './outfitMeasures.ts';
import { listWorn, shareStats, sumStats } from './outfitMeasures.ts';
import { getPieceName, makeStatBar, makeStatIcon } from './outfitParts.ts';
import { createPreviewPane } from './previewPane.ts';
import { getMark, linkTo, makeSection, makeThumbnail } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { listAbout } from './workshopState.ts';

/**
 * One outfit as a whole: its implicits, what may be said about it, and its pieces on each body. `onPoint` hears which piece is pointed
 * at, for its tooltip.
 */
function createOutfitPage(
    workshop: Workshop,
    id: string,
    measure: () => MeasuredOutfit[],
    onPoint: (kind: string) => void,
) {
    const about = { type: 'outfit', id } as const;
    const { kinds = [], look = '' } = findOutfitById(id) ?? {};
    const heading = make('header', { className: 'detail-heading' });
    const implicits = createImplicitFields(workshop, about, measure, (kind) => point(kind));
    const note = createNoteField({ workshop, about });
    const bodies = make('div', { className: 'worn-bodies' });
    const element = make(
        'main',
        { className: 'detail outfit' },
        heading,
        make('p', { className: 'look' }, look),
        implicits.element,
        note.element,
        makeSection('As it is worn', bodies),
    );
    let pointed = '';

    const markPointed = () => {
        for (const piece of element.querySelectorAll<HTMLElement>('[data-piece]'))
            piece.toggleAttribute('data-pointed', piece.dataset.piece === pointed);
    };
    const point = (kind: string) => {
        if (kind === pointed) return;
        pointed = kind;
        markPointed();
        onPoint(kind);
    };
    /** What shows the tooltip of a piece, and leads to it. */
    const pointAt = (kind: string) => ({
        href: linkTo(workshop, { type: 'item', id: kind }),
        onpointerenter: () => point(kind),
        onfocus: () => point(kind),
    });

    const showHeading = () => {
        const all = measure();
        const outfit = all.find((one) => one.id === id);
        const makeLink = (one: MeasuredOutfit) =>
            make('a', { href: linkTo(workshop, { type: 'outfit', id: one.id }) }, one.name);
        const before = all.find((one) => one.id === outfit?.follows);
        const after = all.filter(({ follows }) => follows === id);
        fill(
            heading,
            make('h1', {}, outfit?.name ?? id),
            make('code', {}, id),
            outfit &&
                make(
                    'span',
                    { className: 'about' },
                    outfit.doesDrop
                        ? `Drops at ${describeLevels(outfit.levels)}`
                        : `For ${describeLevels(outfit.levels)}, which drops nowhere yet`,
                ),
            before && make('span', { className: 'about' }, 'Takes over from ', makeLink(before)),
            after.length > 0 &&
                make(
                    'span',
                    { className: 'about' },
                    'Followed by ',
                    ...after.flatMap((one, index) => [index > 0 && ' and ', makeLink(one)]),
                ),
            listAbout(workshop, about).length > 0 &&
                make('span', { className: 'mark', dataset: { mark: 'edited' } }, 'edited'),
        );
    };

    /** The places of a body as the inventory shows them, with what goes there. */
    const makeDoll = (
        { size }: ClassBodyDef,
        worn: readonly WornPiece[],
        having: readonly string[],
    ) => {
        const { content } = workshop.drafted;
        const doll = make(
            'div',
            { className: 'doll' },
            ...worn.map(({ slot, kind }) => {
                const isEdited =
                    kind !== undefined && getMark(workshop, { type: 'item', id: kind });
                const place = kind
                    ? make(
                          'a',
                          {
                              ...{ className: 'worn', ...pointAt(kind) },
                              dataset: {
                                  piece: kind,
                                  implicit: `${having.includes(kind)}`,
                                  ...(isEdited && { mark: 'edited' }),
                              },
                          },
                          makeThumbnail(content, kind),
                          make('span', { className: 'name' }, getPieceName(content, id, kind)),
                      )
                    : make(
                          'span',
                          {
                              className: 'worn',
                              dataset: { empty: '' },
                              title:
                                  slot.grows === undefined
                                      ? 'The outfit has no piece for this'
                                      : 'Part of the body, so nothing goes here',
                          },
                          make('span', { className: 'name' }, slot.label),
                      );
                const { at, size: room } = slot;
                const cells = { x: at.x, y: at.y, w: room.width, h: room.height };
                for (const [name, value] of Object.entries(cells))
                    place.style.setProperty(`--${name}`, `${value}`);
                return place;
            }),
        );
        doll.style.setProperty('--w', `${size.width}`);
        doll.style.setProperty('--h', `${size.height}`);
        return doll;
    };

    /** What it all adds up to, and what of that each piece gives. */
    const makeSums = (worn: readonly WornPiece[], whole: StatLine) => {
        const { content } = workshop.drafted;
        const stats = shareStats(content, whole);
        const all = getStatWorth({ stats: whole });
        const makeRow = (title: Node | string, line: StatLine, share: string) => {
            const own = new Map(shareStats(content, line).map((one) => [one.stat, one.text]));
            return make(
                'tr',
                {},
                make('th', {}, title),
                ...stats.map(({ stat }) =>
                    make('td', { className: 'number' }, own.get(stat) ?? ''),
                ),
                make('td', { className: 'number about' }, share),
            );
        };
        const makeHead = (stat: StatName) => {
            const name = getStatName(content, stat);
            return make(
                'th',
                { className: 'number', title: name, ariaLabel: name },
                makeStatIcon(content, stat),
            );
        };
        const rows = worn.flatMap(({ slot, kind }) => {
            if (kind === undefined) return [];
            const line = sumStats(content, [kind]);
            const share = all === 0 ? 0 : getStatWorth({ stats: line }) / all;
            const link = make(
                'a',
                { ...pointAt(kind), dataset: { piece: kind, slot: slot.name } },
                getPieceName(content, id, kind),
            );
            return [makeRow(link, line, `${Math.round(share * 100)}%`)];
        });
        return make(
            'table',
            { className: 'sums' },
            make(
                'thead',
                {},
                make(
                    'tr',
                    {},
                    make('th', {}, 'Piece'),
                    ...stats.map(({ stat }) => makeHead(stat)),
                    make(
                        'th',
                        {
                            className: 'number',
                            title: 'By what the stats are worth, a yardstick of the workshop',
                        },
                        'Share',
                    ),
                ),
            ),
            make('tbody', {}, ...rows),
            make('tfoot', {}, makeRow('All', whole, '100%')),
        );
    };

    const showBodies = () => {
        const { content } = workshop.drafted;
        const { implicits: all = [] } = measure().find((one) => one.id === id) ?? {};
        const having = all.map(({ on }) => on);
        fill(
            bodies,
            ...Object.entries(content.bodies ?? {}).map(([name, body]) => {
                const worn = listWorn(content, body, kinds);
                const whole = sumStats(
                    content,
                    worn.flatMap(({ kind }) => kind ?? []),
                );
                return make(
                    'section',
                    { className: 'worn-body', dataset: { body: name } },
                    make('h2', {}, body.name),
                    make(
                        'div',
                        { className: 'worn-parts' },
                        makeDoll(body, worn, having),
                        make('div', {}, makeStatBar(content, whole), makeSums(worn, whole)),
                    ),
                );
            }),
        );
        markPointed();
    };

    return {
        element,
        refresh() {
            showHeading();
            implicits.refresh();
            note.refresh();
            showBodies();
        },
        point,
    };
}

/** One outfit as a whole, and beside it the tooltip of the piece that was pointed at last. */
export function createOutfitDetail(
    workshop: Workshop,
    id: string,
    measure: () => MeasuredOutfit[],
): Part {
    let preview: Part | undefined;
    const tooltip = make('div', { className: 'tooltip-of' });
    const page = createOutfitPage(workshop, id, measure, (kind) => {
        preview = createPreviewPane(workshop, { type: 'item', id: kind });
        fill(tooltip, preview.element);
        preview.refresh();
    });
    const element = make('div', { className: 'open' }, page.element, tooltip);
    // Something to see from the start: what one would wear it for.
    const { implicits = [], kinds = [] } = measure().find((one) => one.id === id) ?? {};
    const first = implicits[0]?.on ?? kinds[0];
    if (first !== undefined) page.point(first);
    return {
        element,
        refresh() {
            page.refresh();
            preview?.refresh();
        },
    };
}
