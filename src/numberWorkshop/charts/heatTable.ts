import { make } from '../../workshopKit/pageParts.ts';
import { BAND } from '../expectedCurve.ts';
import { formatTimes, makeFigure } from './chartParts.ts';

/** Blue below what it should be, red above it, and grey where it is right. */
const [BELOW, RIGHT, ABOVE] = ['#1b64be', '#383a44', '#b8393c'];

/** What a multiple of the curve is, in a word and a sign, as colour alone never says it. */
export function judge(times: number): { word: string; sign: string } {
    if (times >= BAND.broken) return { word: 'broken', sign: '▲▲' };
    if (times > BAND.most) return { word: 'too much', sign: '▲' };
    if (times < BAND.least) return { word: 'too little', sign: '▼' };
    return { word: 'fine', sign: '' };
}

function paint(times: number): string {
    const [end, limit] = times < 1 ? [BELOW, 1 / 5] : [ABOVE, BAND.broken];
    const part = Math.min(1, Math.log(times) / Math.log(limit));
    return `color-mix(in oklab, ${end} ${Math.round(part * 100)}%, ${RIGHT})`;
}

export interface HeatRow {
    group: string;
    name: string;
    /** How many times what it should be, for each level. */
    times: readonly number[];
}

/** How far everyone is from the curve at each level, all in one table. */
export function makeHeatTable(
    title: string,
    note: string,
    levels: readonly number[],
    rows: readonly HeatRow[],
): HTMLElement {
    return makeFigure(
        title,
        note,
        make(
            'table',
            { className: 'heat' },
            make(
                'thead',
                {},
                make(
                    'tr',
                    {},
                    make('th', { colSpan: 2 }, 'Level'),
                    ...levels.map((level) => make('th', {}, `${level}`)),
                ),
            ),
            make(
                'tbody',
                {},
                ...rows.map(({ group, name, times }, index) =>
                    make(
                        'tr',
                        { dataset: { first: `${rows[index - 1]?.group !== group}` } },
                        make('th', {}, rows[index - 1]?.group === group ? '' : group),
                        make('th', { className: 'caption' }, name),
                        ...times.map((one) => {
                            const { word, sign } = judge(one);
                            const cell = make(
                                'td',
                                { title: word, dataset: { verdict: word } },
                                formatTimes(one),
                                make('small', {}, sign),
                            );
                            cell.style.background = paint(one);
                            return cell;
                        }),
                    ),
                ),
            ),
        ),
    );
}
