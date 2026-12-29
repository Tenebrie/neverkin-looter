import { getStatName } from '../client/statText.ts';
import type { StatName } from '../sim/stats.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeChoices } from '../workshopKit/pageParts.ts';
import { makeSelect } from '../workshopKit/fields.ts';
import { BASE_STATS, LEVELS } from './catalogue.ts';
import { createGapTable } from './gapTable.ts';
import { getStatWorth } from './itemMeasures.ts';
import type { MeasuredOutfit, OutfitFilter } from './outfitMeasures.ts';
import { filterOutfits, sortOutfits } from './outfitMeasures.ts';
import {
    formatLevels,
    formatNeeds,
    getPieceName,
    makeStatBar,
    makeStatIcon,
    readImplicitPlain,
} from './outfitParts.ts';
import { linkTo, makeThumbnail } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { listAbout } from './workshopState.ts';

const IMPLICIT_CHOICES = { '': 'All', missing: 'Without', there: 'With' } as const;

/** Every stat that some outfit has, in the order of the character sheet. */
const listStatsOf = (all: readonly MeasuredOutfit[]): StatName[] =>
    BASE_STATS.filter((stat) => all.some(({ stats }) => (stats[stat] ?? 0) !== 0));

/** Every outfit to compare, with ways to narrow them down, and beside them which pairs of stats nobody wears yet. */
export function createOutfitTable(workshop: Workshop, measure: () => MeasuredOutfit[]): Part {
    const controls = make('div', { className: 'outfit-controls' });
    const table = make('table', { className: 'outfit-table' });
    const none = make('p', { className: 'empty' });
    const help = make(
        'p',
        { className: 'help' },
        'Stats are what one person gets from all pieces but those for feet and hooves, which all give move speed. In the bars, each is as wide as what it is worth, by the yardstick that Balance has too. Pieces with a frame have an implicit.',
    );
    const gaps = createGapTable(workshop);
    const element = make(
        'main',
        { className: 'outfits' },
        controls,
        make(
            'div',
            { className: 'outfits-beside' },
            make('div', {}, table, none, help),
            gaps.element,
        ),
    );

    const showControls = (all: readonly MeasuredOutfit[], filter: OutfitFilter, count: number) => {
        const { content } = workshop.drafted;
        const { having, implicit, from, to } = filter;
        const last = Math.max(...LEVELS, ...all.map(({ levels }) => levels.from));
        const makeBound = (label: string, bound: number, onChoose: (level: number) => void) => {
            const options = Array.from({ length: last }, (_, index) => `${index + 1}`);
            const select = makeSelect(
                [{ value: '0', text: 'any' }, ...options.map((value) => ({ value, text: value }))],
                (value) => onChoose(Number(value)),
            );
            select.ariaLabel = label;
            select.dataset.key = label;
            select.value = `${bound}`;
            return select;
        };
        const missing = all.filter(({ implicits }) => implicits.length === 0).length;
        fill(
            controls,
            make('span', { className: 'caption' }, 'Levels'),
            make(
                'span',
                { className: 'level-range' },
                makeBound('From level', from, (level) =>
                    workshop.go(
                        { from: level, ...(to !== 0 && to < level && { to: level }) },
                        true,
                    ),
                ),
                'to',
                makeBound('To level', to, (level) =>
                    workshop.go(
                        { to: level, ...(level !== 0 && level < from && { from: level }) },
                        true,
                    ),
                ),
            ),
            make('span', { className: 'caption' }, 'With'),
            makeChoices(
                'With',
                listStatsOf(all),
                (stat) => having.includes(stat),
                (stat) =>
                    workshop.go(
                        {
                            having: having.includes(stat)
                                ? having.filter((one) => one !== stat)
                                : [...having, stat],
                        },
                        true,
                    ),
                (stat) =>
                    make(
                        'span',
                        { className: 'stat-name' },
                        makeStatIcon(content, stat),
                        getStatName(content, stat),
                    ),
            ),
            make('span', { className: 'caption' }, 'Implicit'),
            makeChoices(
                'Implicit',
                ['', 'missing', 'there'] as const,
                (one) => one === implicit,
                (one) => workshop.go({ implicit: one }, true),
                (one) => IMPLICIT_CHOICES[one],
            ),
            make(
                'span',
                { className: 'caption' },
                `${count} of ${all.length} outfits, ${missing} of all without an implicit`,
            ),
        );
    };

    const makeSorter = (id: string, text: string | Node, title: string) => {
        const sort = workshop.address.sort || 'level';
        const by = sort.replace(/^-/, '');
        const isDown = sort.startsWith('-');
        // Words and levels go up first, and amounts down.
        const isUpFirst = id === 'name' || id === 'level';
        const next = by === id ? !isDown : !isUpFirst;
        return make(
            'button',
            {
                ...{ type: 'button', className: 'quiet sorter', title, ariaLabel: title },
                dataset: {
                    key: `sort ${id}`,
                    ...(by === id && { sorted: isDown ? 'down' : 'up' }),
                },
                attributes: { 'aria-pressed': `${by === id}` },
                onclick: () => workshop.go({ sort: `${next ? '-' : ''}${id}` }, true),
            },
            text,
        );
    };

    const makeRow = (outfit: MeasuredOutfit) => {
        const { content } = workshop.drafted;
        const { id, name, kinds, levels, doesDrop, depth, implicits, stats } = outfit;
        const about = { type: 'outfit', id } as const;
        const isEdited = listAbout(workshop, about).length > 0;
        return make(
            'tr',
            { dataset: { outfit: id, depth: `${depth}` } },
            make(
                'th',
                {},
                make(
                    'a',
                    {
                        ...{ className: 'row', href: linkTo(workshop, about) },
                        dataset: { key: id, ...(isEdited && { mark: 'edited' }) },
                    },
                    // Under the one that it takes over from.
                    depth > 0 && make('span', { className: 'after' }, '↳'),
                    make('span', { className: 'name' }, name),
                ),
            ),
            make(
                'td',
                {},
                formatLevels(levels),
                !doesDrop && make('span', { className: 'about' }, ' not yet'),
            ),
            make(
                'td',
                {},
                make(
                    'span',
                    { className: 'pieces' },
                    ...kinds.map((kind) =>
                        make(
                            'a',
                            {
                                href: linkTo(workshop, { type: 'item', id: kind }),
                                title: content.items?.[kind]?.name ?? kind,
                                dataset: { implicit: `${implicits.some(({ on }) => on === kind)}` },
                            },
                            makeThumbnail(content, kind),
                        ),
                    ),
                ),
            ),
            make('td', {}, makeStatBar(content, stats)),
            make('td', { className: 'number' }, getStatWorth({ stats }).toFixed(0)),
            make(
                'td',
                { className: 'implicit-text', dataset: { told: `${implicits.length > 0}` } },
                ...implicits.map((one) =>
                    make(
                        'p',
                        {},
                        make(
                            'span',
                            { className: 'about' },
                            `${getPieceName(content, id, one.on)}, ${formatNeeds(one)}`,
                        ),
                        readImplicitPlain(one),
                    ),
                ),
                implicits.length === 0 && 'None yet',
            ),
        );
    };

    return {
        element,
        refresh() {
            const { content } = workshop.drafted;
            const { sort, having, implicit, from, to } = workshop.address;
            const all = measure();
            const filter = { having, implicit, from, to };
            const shown = sortOutfits(filterOutfits(all, filter), sort);
            showControls(all, filter, shown.length);
            fill(
                table,
                make(
                    'thead',
                    {},
                    make(
                        'tr',
                        {},
                        make('th', {}, makeSorter('name', 'Outfit', 'Sort by name')),
                        make('th', {}, makeSorter('level', 'Levels', 'Sort by level')),
                        make('th', {}, 'Pieces'),
                        make(
                            'th',
                            {},
                            make(
                                'span',
                                { className: 'stat-sorters' },
                                'Stats',
                                ...listStatsOf(all).map((stat) =>
                                    makeSorter(
                                        stat,
                                        makeStatIcon(content, stat),
                                        `Sort by ${getStatName(content, stat)}`,
                                    ),
                                ),
                            ),
                        ),
                        make(
                            'th',
                            { className: 'number' },
                            makeSorter(
                                'worth',
                                'Worth',
                                'Sort by what the stats are worth. A yardstick of the workshop, as in Balance, and no rule of the game',
                            ),
                        ),
                        make('th', {}, 'Implicit'),
                    ),
                ),
                make('tbody', {}, ...shown.map(makeRow)),
            );
            none.textContent = shown.length === 0 ? 'No outfit is like that.' : '';
            gaps.show(all, filter);
        },
    };
}
