import { make } from '../../workshopKit/pageParts.ts';
import type { Card, Format } from './chartParts.ts';
import { addTip, draw, formatAmount, makeFigure, makeLegend, makeTable } from './chartParts.ts';
import { createScale } from './chartScale.ts';

const BAR = 16;

export interface BarRow {
    name: string;
    /** Missing for what the game doesn't have yet. */
    value: number | undefined;
    color: string;
    /** What it should be, a line across its bar. */
    ideal?: number;
    /** A line of its own above it, for the first of several that belong together. */
    group?: string;
    /** More about it, for its tip. */
    more?: readonly { name: string; value: string }[];
    /** What it is in the game, for its tip. */
    card?: Card | undefined;
}

interface BarChartSetup {
    title: string;
    note: string;
    rows: readonly BarRow[];
    /** What the lines across the bars are called. */
    idealName?: string;
    format?: Format;
    width?: number;
    /** How much of the width is for names. */
    left?: number;
}

const roundedRight = (x: number, y: number, width: number, height: number) => {
    const radius = Math.min(4, width);
    return `M${x} ${y}h${width - radius}q${radius} 0 ${radius} ${radius}v${height - 2 * radius}q0 ${radius} ${-radius} ${radius}h${radius - width}Z`;
};

/** Lying bars from the same zero, each with what it should be. */
export function makeBarChart({
    title,
    note,
    rows,
    idealName,
    format = formatAmount,
    width = 560,
    left = 150,
}: BarChartSetup): HTMLElement {
    const right = 56;
    const scale = createScale(
        'linear',
        rows.flatMap(({ value = 0, ideal = 0 }) => [value, ideal]),
    );
    const toX = (value: number) => left + scale.place(value) * (width - left - right);
    const svg = draw('svg');
    const marks: SVGElement[] = [];
    let y = 4;
    for (const { name, value, color, ideal, group, more = [], card } of rows) {
        if (group !== undefined) {
            y += marks.length > 0 ? 12 : 0;
            marks.push(draw('text', { class: 'group', x: 0, y: y + 12 }, group));
            y += 20;
        }
        const middle = y + BAR / 2;
        const row = draw(
            'g',
            { class: 'bar' },
            draw('rect', { class: 'hit', x: 0, y: y - 4, width, height: BAR + 8 }),
            draw('text', { x: left - 10, y: middle + 4, 'text-anchor': 'end' }, name),
        );
        const barWidth = toX(value ?? 0) - left;
        const text = value === undefined ? '' : format(value);
        if (barWidth > 0)
            row.append(draw('path', { d: roundedRight(left, y, barWidth, BAR), fill: color }));
        const label = Math.max(toX(value ?? 0), ideal === undefined ? 0 : toX(ideal)) + 8;
        if (ideal !== undefined)
            row.append(
                draw('line', {
                    class: 'goal',
                    x1: toX(ideal),
                    x2: toX(ideal),
                    y1: y - 4,
                    y2: y + BAR + 4,
                }),
            );
        row.append(draw('text', { class: 'end', x: label, y: middle + 4 }, text));
        addTip(
            row,
            group === undefined ? name : `${group}: ${name}`,
            [
                { name: 'measured', value: text || 'none yet', color },
                ...(ideal === undefined || idealName === undefined
                    ? []
                    : [{ name: idealName, value: format(ideal), color: 'var(--bright)' }]),
                ...more,
            ],
            card,
        );
        marks.push(row);
        y += BAR + 10;
    }
    svg.append(draw('line', { class: 'base', x1: left, x2: left, y1: 0, y2: y - 4 }), ...marks);
    for (const [key, value] of Object.entries({ width, height: y, viewBox: `0 0 ${width} ${y}` }))
        svg.setAttribute(key, `${value}`);
    const moreNames = rows[0]?.more?.map((one) => one.name) ?? [];
    let lastGroup = '';
    return makeFigure(
        title,
        note,
        idealName === undefined
            ? undefined
            : makeLegend([{ name: idealName, color: 'var(--bright)', mark: 'dashes' }]),
        make('div', { className: 'plot' }, svg),
        makeTable({
            head: ['', 'Measured', ...(idealName === undefined ? [] : [idealName]), ...moreNames],
            rows: rows.map(({ name, value, ideal, group, more = [] }) => {
                lastGroup = group ?? lastGroup;
                return [
                    lastGroup ? `${lastGroup}, ${name}` : name,
                    value === undefined ? '' : format(value),
                    ...(idealName === undefined ? [] : [ideal === undefined ? '' : format(ideal)]),
                    ...more.map((one) => one.value),
                ];
            }),
        }),
    );
}

export interface StackPart {
    name: string;
    color: string;
    /** One for each column. */
    values: readonly number[];
}

/** Standing bars made of parts, the first at the bottom. */
export function makeStackChart({
    title,
    note,
    columns,
    parts,
    columnName,
    format = formatAmount,
}: {
    title: string;
    note: string;
    columns: readonly string[];
    parts: readonly StackPart[];
    columnName: string;
    format?: Format;
}): HTMLElement {
    const [width, height] = [560, 280];
    const [left, bottom, top] = [40, height - 26, 18];
    const totals = columns.map((_, index) =>
        parts.reduce((sum, { values }) => sum + (values[index] ?? 0), 0),
    );
    const scale = createScale('linear', totals);
    const toHeight = (value: number) => scale.place(value) * (bottom - top);
    const svg = draw('svg', { width, height, viewBox: `0 0 ${width} ${height}` });
    for (const tick of scale.ticks) {
        const y = bottom - toHeight(tick);
        svg.append(
            draw('line', {
                class: tick === 0 ? 'base' : 'grid',
                x1: left,
                x2: width,
                y1: y,
                y2: y,
            }),
            draw('text', { x: left - 8, y: y + 4, 'text-anchor': 'end' }, format(tick)),
        );
    }
    const step = (width - left) / columns.length;
    columns.forEach((column, index) => {
        const x = left + step * (index + 0.5) - 12;
        const group = draw(
            'g',
            { class: 'bar' },
            draw('rect', { class: 'hit', x: x - 8, y: top, width: 40, height: bottom - top }),
        );
        let y = bottom;
        for (const { color, values } of parts) {
            const tall = toHeight(values[index] ?? 0);
            // The gap between two parts is the surface itself.
            if (tall > 2)
                group.append(
                    draw('rect', {
                        x,
                        y: y - tall + 2,
                        width: 24,
                        height: tall - 2,
                        fill: color,
                        rx: 1,
                    }),
                );
            y -= tall;
        }
        group.append(
            draw('text', { x: x + 12, y: height - 8, 'text-anchor': 'middle' }, column),
            draw(
                'text',
                { class: 'end', x: x + 12, y: y - 6, 'text-anchor': 'middle' },
                format(totals[index] ?? 0),
            ),
        );
        addTip(group, `${columnName} ${column}`, [
            ...parts.toReversed().map(({ name, color, values }) => ({
                ...{ name, color },
                value: format(values[index] ?? 0),
            })),
            { name: 'in all', value: format(totals[index] ?? 0) },
        ]);
        svg.append(group);
    });
    return makeFigure(
        title,
        note,
        makeLegend(parts.map(({ name, color }) => ({ name, color, mark: 'block' }))),
        make('div', { className: 'plot' }, svg),
        makeTable({
            head: [columnName, ...parts.map(({ name }) => name), 'In all'],
            rows: columns.map((column, index) => [
                column,
                ...parts.map(({ values }) => format(values[index] ?? 0)),
                format(totals[index] ?? 0),
            ]),
        }),
    );
}
