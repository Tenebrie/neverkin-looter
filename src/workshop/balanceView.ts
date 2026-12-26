import { formatStat, getStatName } from '../client/statText.ts';
import { isUnique } from '../sim/affixes.ts';
import type { StatName } from '../sim/stats.ts';
import { getPlaces, listItems, listLevels, listPlaces, toTitle } from './catalogue.ts';
import { createNoteField } from './fieldEditors.ts';
import { getStatWorth, measureItem } from './itemMeasures.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeChoices } from '../workshopKit/pageParts.ts';
import { createLevelChoice } from './previewPane.ts';
import { makeThumbnail } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';

interface Column {
    id: string;
    title: string;
    /** What it is sorted by. */
    read: (row: Row) => number | string | undefined;
    show: (value: number) => string;
    help?: string;
}

interface Row {
    id: string;
    name: string;
    isUnique: boolean;
    hands: number;
    measures: ReturnType<typeof measureItem>;
}

const round = (value: number) => value.toFixed(1);

function listColumns(workshop: Workshop, rows: readonly Row[]): Column[] {
    const { content } = workshop.drafted;
    const stats = [
        ...new Set(rows.flatMap(({ measures }) => Object.keys(measures.stats) as StatName[])),
    ];
    const hasWeapons = rows.some(({ measures }) => measures.weapon);
    const weapon: Column[] = [
        {
            ...{ id: 'perSecond', title: 'Per second', show: round },
            read: ({ measures }) => measures.weapon?.perSecond,
            help: 'What a skill deals that uses 100% of the weapon’s attack damage or spell power, whichever it is for, if bare hands would use it once a second',
        },
        {
            ...{ id: 'least', title: 'Least damage', show: round },
            read: ({ measures }) => measures.weapon?.least,
        },
        {
            ...{ id: 'most', title: 'Most damage', show: round },
            read: ({ measures }) => measures.weapon?.most,
        },
        {
            ...{ id: 'speed', title: 'Speed', show: (value) => `${Math.round(value * 100)}%` },
            read: ({ measures }) => measures.weapon?.speed,
        },
        { id: 'hands', title: 'Hands', show: String, read: ({ hands }) => hands },
    ];
    return [
        { id: 'name', title: 'Item', show: String, read: ({ name }) => name },
        ...(hasWeapons ? weapon : []),
        {
            ...{ id: 'worth', title: 'Stats worth', show: round },
            read: ({ measures }) => getStatWorth(measures),
            help: 'A yardstick of the workshop: a whole outfit is worth about 100. It is no rule of the game, and leaves a weapon’s own damage out',
        },
        ...stats.map((stat): Column => ({
            id: stat,
            title: getStatName(content, stat),
            read: ({ measures }) => measures.stats[stat],
            show: (value) => formatStat(stat, value).replace('+', ''),
        })),
    ];
}

/** Whatever has no value is last, either way. */
function sortRows(rows: readonly Row[], { read }: Column, isDown: boolean): Row[] {
    return rows.toSorted((one, other) => {
        const [a, b] = [read(one), read(other)];
        if (a === undefined || b === undefined)
            return Number(a === undefined) - Number(b === undefined);
        const order =
            typeof a === 'number' && typeof b === 'number' ? a - b : `${a}`.localeCompare(`${b}`);
        return isDown ? -order : order;
    });
}

/** Everything worn on one place that drops at the same item level, next to each other. */
export function createBalanceView(workshop: Workshop): Part {
    const controls = make('div', { className: 'balance-controls' });
    const table = make('table');
    const note = make('div', { className: 'place-note' });
    const element = make('main', { className: 'balance' }, controls, table, note);
    let noted: { place: string; part: Part } | undefined;
    return {
        element,
        refresh() {
            const { content } = workshop.drafted;
            const { id, level, sort } = workshop.address;
            const places = listPlaces(content);
            const place = places.find((one) => one === id) ?? places[0] ?? '';
            const here = listItems(content).filter(([, def]) => getPlaces(def).includes(place));
            const rows = here
                .filter(([, def]) => listLevels(def).includes(level))
                .map(([id, def]): Row => ({
                    ...{ id, name: def.name, isUnique: isUnique(def), hands: def.fills ?? 1 },
                    measures: measureItem(content, id),
                }));
            const columns = listColumns(workshop, rows);
            const wanted = sort.replace(/^-/, '');
            // What tells the most about it: the damage of weapons, and the stats of anything else.
            const sorted = columns.find((column) => column.id === wanted) ?? columns[1];
            const isDown = sort === '' || sort.startsWith('-');
            fill(
                controls,
                makeChoices(
                    'Place',
                    places,
                    (one) => one === place,
                    (one) => workshop.go({ id: one }, true),
                    toTitle,
                ),
                make('span', { className: 'caption' }, 'Item level'),
                createLevelChoice(workshop),
                make(
                    'span',
                    { className: 'caption' },
                    `${rows.length} of ${here.length} drop at level ${level}`,
                ),
            );
            const makeHead = (column: Column) => {
                const isSorted = column === sorted;
                const next = isSorted && isDown ? column.id : `-${column.id}`;
                const direction = isSorted ? (isDown ? 'descending' : 'ascending') : 'none';
                return make(
                    'th',
                    {
                        className: column.id === 'name' ? '' : 'number',
                        attributes: { 'aria-sort': direction },
                    },
                    make(
                        'button',
                        {
                            ...{ type: 'button', className: 'quiet', title: column.help ?? '' },
                            dataset: { key: `sort ${column.id}` },
                            onclick: () => workshop.go({ sort: next }, true),
                        },
                        column.title,
                    ),
                );
            };
            const makeRow = (row: Row) =>
                make(
                    'tr',
                    {},
                    ...columns.map((column) => {
                        if (column.id === 'name')
                            return make(
                                'th',
                                {},
                                make(
                                    'a',
                                    {
                                        className: 'row',
                                        href: workshop.link({ view: 'items', id: row.id }),
                                        dataset: { key: row.id, unique: `${row.isUnique}` },
                                    },
                                    makeThumbnail(content, row.id),
                                    row.name || row.id,
                                ),
                            );
                        const value = column.read(row);
                        return make(
                            'td',
                            { className: 'number', dataset: { sorted: `${column === sorted}` } },
                            typeof value === 'number' ? column.show(value) : '',
                        );
                    }),
                );
            const inOrder = sorted ? sortRows(rows, sorted, isDown) : rows;
            fill(
                table,
                make('thead', {}, make('tr', {}, ...columns.map(makeHead))),
                make('tbody', {}, ...inOrder.map(makeRow)),
            );
            if (noted?.place !== place) {
                const about = { type: 'place', id: place } as const;
                noted = { place, part: createNoteField({ workshop, about }) };
                fill(note, noted.part.element);
            }
            noted.part.refresh();
        },
    };
}
