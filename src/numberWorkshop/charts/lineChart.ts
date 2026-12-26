import { make } from '../../workshopKit/pageParts.ts';
import type { Format, LegendEntry } from './chartParts.ts';
import {
    draw,
    formatAmount,
    hideTip,
    makeFigure,
    makeLegend,
    makeTable,
    showTip,
} from './chartParts.ts';
import type { ScaleKind } from './chartScale.ts';
import { createScale } from './chartScale.ts';

export interface LinePoint {
    level: number;
    value: number;
    /** Where most of what was measured is, around it. */
    range?: { low: number; high: number };
    /** The most that anyone had, which only the table says. */
    luckiest?: number;
}

export interface ChartLine {
    name: string;
    color: string;
    points: readonly LinePoint[];
}

export interface LineChartSetup {
    title: string;
    note: string;
    lines: readonly ChartLine[];
    /** What it should be, as a dashed line, and between which multiples of it is fine. */
    ideal?: {
        name: string;
        at: (level: number) => number;
        band?: { least: number; most: number; name: string };
    };
    scale: ScaleKind;
    format?: Format;
    size?: 'large' | 'small';
    /** The last level that the game has today. */
    today?: number;
}

const SIZES = {
    large: { width: 760, height: 360 },
    small: { width: 372, height: 190 },
} as const;
const MARGIN = { left: 48, right: 14, top: 12, bottom: 26 };
/** Names at the ends of lines need this much between them, or only the legend has them. */
const LABEL_GAP = 15;
const LABEL_ROOM = 96;
const IDEAL_COLOR = 'var(--quiet)';

/** Lines by level, with what they should be. The levels are those of the first line. */
export function makeLineChart({
    title,
    note,
    lines,
    ideal,
    scale: kind,
    format = formatAmount,
    size = 'large',
    today,
}: LineChartSetup): HTMLElement {
    const levels = lines[0]?.points.map(({ level }) => level) ?? [];
    const [first = 1, last = 1] = [levels[0], levels.at(-1)];
    const { width, height } = SIZES[size];
    const band = ideal?.band;
    const ideals = ideal ? levels.map((level) => ideal.at(level)) : [];
    const scale = createScale(kind, [
        ...lines.flatMap(({ points }) =>
            points.flatMap(({ value, range }) => [
                value,
                ...(range ? [range.low, range.high] : []),
            ]),
        ),
        ...ideals,
        ...(band ? ideals.flatMap((value) => [value * band.least, value * band.most]) : []),
    ]);
    const bottom = height - MARGIN.bottom;
    const toY = (value: number) => bottom - scale.place(value) * (bottom - MARGIN.top);
    const ends = lines
        .map(({ name, points }) => ({ name, y: toY(points.at(-1)?.value ?? 0) }))
        .sort((a, b) => a.y - b.y);
    const isApart = ends.every(
        ({ y }, index) => index === 0 || y - ends[index - 1]!.y >= LABEL_GAP,
    );
    const hasLabels = size === 'large' && lines.length > 1 && isApart;
    const right = width - MARGIN.right - (hasLabels ? LABEL_ROOM : 0);
    const toX = (level: number) =>
        MARGIN.left + ((level - first) / Math.max(1, last - first)) * (right - MARGIN.left);

    const toPath = (points: readonly { level: number; value: number }[]) =>
        points
            .map(({ level, value }, index) => `${index ? 'L' : 'M'}${toX(level)} ${toY(value)}`)
            .join('');
    /** The surface between two lines. */
    const toArea = (edges: readonly { level: number; low: number; high: number }[]) =>
        `${toPath(edges.map(({ level, high }) => ({ level, value: high })))}L${toPath(
            edges.toReversed().map(({ level, low }) => ({ level, value: low })),
        ).slice(1)}Z`;

    const svg = draw('svg', {
        ...{ width, height, viewBox: `0 0 ${width} ${height}` },
        ...{ role: 'img', 'aria-label': title, tabindex: 0 },
    });
    for (const tick of scale.ticks) {
        const y = toY(tick);
        svg.append(
            draw('line', { class: 'grid', x1: MARGIN.left, x2: right, y1: y, y2: y }),
            draw('text', { x: MARGIN.left - 8, y: y + 4, 'text-anchor': 'end' }, format(tick)),
        );
    }
    let lastLabel = -Infinity;
    for (const level of levels) {
        if (toX(level) - lastLabel < 24) continue;
        lastLabel = toX(level);
        svg.append(
            draw('text', { x: lastLabel, y: height - 8, 'text-anchor': 'middle' }, `${level}`),
        );
    }
    if (ideal && band) {
        const edges = levels.map((level) => ({
            level,
            low: ideal.at(level) * band.least,
            high: ideal.at(level) * band.most,
        }));
        svg.append(draw('path', { class: 'band', d: toArea(edges) }));
    }
    if (today !== undefined && today > first && today < last) {
        const x = toX(today);
        svg.append(
            draw('line', { class: 'today', x1: x, x2: x, y1: MARGIN.top, y2: bottom }),
            ...(size === 'large'
                ? [draw('text', { x: x + 6, y: MARGIN.top + 10 }, 'The game today ends here')]
                : []),
        );
    }
    for (const { color, points } of lines) {
        const edges = points.flatMap(({ level, range }) => (range ? [{ level, ...range }] : []));
        if (edges.length > 1)
            svg.append(draw('path', { d: toArea(edges), fill: color, 'fill-opacity': 0.1 }));
    }
    if (ideal)
        svg.append(
            draw('path', {
                class: 'ideal',
                d: toPath(levels.map((level) => ({ level, value: ideal.at(level) }))),
            }),
        );
    for (const { name, color, points } of lines) {
        svg.append(draw('path', { class: 'line', d: toPath(points), stroke: color }));
        const end = points.at(-1);
        if (!end) continue;
        const [x, y] = [toX(end.level), toY(end.value)];
        svg.append(draw('circle', { class: 'dot', cx: x, cy: y, r: 4, fill: color }));
        if (hasLabels) svg.append(draw('text', { class: 'end', x: x + 10, y: y + 4 }, name));
    }

    const crosshair = draw('line', { class: 'crosshair', y1: MARGIN.top, y2: bottom });
    crosshair.style.display = 'none';
    svg.append(crosshair);
    const describe = ({ value, range }: LinePoint) =>
        range ? `${format(value)} (${format(range.low)}–${format(range.high)})` : format(value);
    let shown = 0;
    const point = (index: number, at?: { x: number; y: number }) => {
        shown = Math.max(0, Math.min(levels.length - 1, index));
        const level = levels[shown];
        if (level === undefined) return;
        const x = toX(level);
        crosshair.setAttribute('x1', `${x}`);
        crosshair.setAttribute('x2', `${x}`);
        crosshair.style.display = '';
        const box = svg.getBoundingClientRect();
        showTip(
            `Level ${level}`,
            [
                ...lines.flatMap(({ name, color, points }) => {
                    const here = points[shown];
                    return here ? [{ name, color, value: describe(here) }] : [];
                }),
                ...(ideal
                    ? [{ name: ideal.name, color: IDEAL_COLOR, value: format(ideal.at(level)) }]
                    : []),
            ],
            { x: box.left + x, y: at?.y ?? box.top + box.height / 2 },
        );
    };
    const leave = () => {
        crosshair.style.display = 'none';
        hideTip();
    };
    svg.addEventListener('pointermove', ({ clientX, clientY }) => {
        const x = clientX - svg.getBoundingClientRect().left;
        const distances = levels.map((level) => Math.abs(toX(level) - x));
        point(distances.indexOf(Math.min(...distances)), { x: clientX, y: clientY });
    });
    svg.addEventListener('pointerleave', leave);
    svg.addEventListener('focus', () => {
        if (svg.matches(':focus-visible')) point(shown);
    });
    svg.addEventListener('blur', leave);
    svg.addEventListener('keydown', (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (step === undefined) return;
        event.preventDefault();
        point(shown + step);
    });

    const legend: LegendEntry[] = [
        ...(lines.length > 1 || ideal
            ? lines.map(({ name, color }) => ({ name, color, mark: 'line' as const }))
            : []),
        ...(ideal ? [{ name: ideal.name, color: IDEAL_COLOR, mark: 'dashes' as const }] : []),
        ...(band ? [{ name: band.name, color: IDEAL_COLOR, mark: 'area' as const }] : []),
    ];
    const table = {
        head: ['Level', ...lines.map(({ name }) => name), ...(ideal ? [ideal.name] : [])],
        rows: levels.map((level, index) => [
            `${level}`,
            ...lines.map(({ points }) => {
                const here = points[index];
                if (!here) return '';
                const { luckiest } = here;
                const best = luckiest === undefined ? '' : `, luckiest ${format(luckiest)}`;
                return describe(here) + best;
            }),
            ...(ideal ? [format(ideal.at(level))] : []),
        ]),
    };
    return makeFigure(
        title,
        note,
        size === 'large' && legend.length > 0 ? makeLegend(legend) : undefined,
        make('div', { className: 'plot' }, svg),
        // The small ones stand above a table of their own.
        size === 'large' ? makeTable(table) : undefined,
    );
}
