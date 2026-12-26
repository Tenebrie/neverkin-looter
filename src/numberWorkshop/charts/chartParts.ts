import { make } from '../../workshopKit/pageParts.ts';

// What the charts of the number workshop have in common.

const SVG = 'http://www.w3.org/2000/svg';

/** An SVG element with these attributes and children. */
export function draw<Tag extends keyof SVGElementTagNameMap>(
    tag: Tag,
    attributes: Readonly<Record<string, string | number>> = {},
    ...children: readonly (Node | string)[]
): SVGElementTagNameMap[Tag] {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, `${value}`);
    element.append(...children);
    return element;
}

export type Format = (value: number) => string;

/** As many digits as are worth reading: 9.6, 48 or 1,200. */
export const formatAmount: Format = (value) =>
    Math.abs(value) >= 1000
        ? Number(value.toPrecision(3)).toLocaleString('en')
        : `${Number(value.toPrecision(Math.abs(value) < 10 ? 2 : 3))}`;

export const formatTimes: Format = (value) => `${value.toFixed(value < 10 ? 1 : 0)}×`;

export interface LegendEntry {
    name: string;
    color: string;
    /** How it is drawn in the chart. */
    mark: 'line' | 'dashes' | 'area' | 'block';
}

export const makeLegend = (entries: readonly LegendEntry[]): HTMLElement =>
    make(
        'ul',
        { className: 'legend' },
        ...entries.map(({ name, color, mark }) => {
            const key = make('i', { dataset: { mark } });
            key.style.setProperty('--color', color);
            return make('li', {}, key, name);
        }),
    );

export interface TableRows {
    head: readonly string[];
    rows: readonly (readonly string[])[];
}

/** Every number of a chart, for whoever wants to read them. */
export const makeTable = ({ head, rows }: TableRows): HTMLElement =>
    make(
        'details',
        { className: 'numbers' },
        make('summary', {}, 'Numbers'),
        make(
            'table',
            {},
            make('thead', {}, make('tr', {}, ...head.map((one) => make('th', {}, one)))),
            make(
                'tbody',
                {},
                ...rows.map(([name = '', ...values]) =>
                    make(
                        'tr',
                        {},
                        make('th', {}, name),
                        ...values.map((value) => make('td', { className: 'number' }, value)),
                    ),
                ),
            ),
        ),
    );

/** A chart with what it says about itself around it. */
export const makeFigure = (
    title: string,
    note: string,
    ...children: readonly (Node | undefined)[]
): HTMLElement =>
    make(
        'figure',
        { attributes: { 'aria-label': title } },
        make('figcaption', {}, make('h3', {}, title), make('p', { className: 'help' }, note)),
        ...children,
    );

export interface TipRow {
    name: string;
    value: string;
    color?: string;
}

const tip = make('div', { className: 'tip', attributes: { role: 'status' } });
tip.hidden = true;

export function showTip(title: string, rows: readonly TipRow[], at: { x: number; y: number }) {
    if (!tip.isConnected) document.body.append(tip);
    tip.replaceChildren(
        make('strong', {}, title),
        ...rows.map(({ name, value, color }) => {
            const key = make('i');
            key.style.setProperty('--color', color ?? 'transparent');
            return make('div', {}, key, make('b', {}, value), make('span', {}, name));
        }),
    );
    tip.hidden = false;
    const { width, height } = tip.getBoundingClientRect();
    const fits = at.x + 16 + width < innerWidth;
    tip.style.left = `${fits ? at.x + 16 : at.x - 16 - width}px`;
    tip.style.top = `${Math.max(4, Math.min(innerHeight - height - 4, at.y - height / 2))}px`;
}

export function hideTip(): void {
    tip.hidden = true;
}

/** Shows a tip for as long as the pointer or the focus is on an element. */
export function addTip(element: SVGElement, title: string, rows: readonly TipRow[]) {
    element.setAttribute('tabindex', '0');
    element.addEventListener('pointermove', ({ clientX, clientY }) =>
        showTip(title, rows, { x: clientX, y: clientY }),
    );
    element.addEventListener('focus', () => {
        const { right, top, height } = element.getBoundingClientRect();
        showTip(title, rows, { x: right, y: top + height / 2 });
    });
    element.addEventListener('pointerleave', hideTip);
    element.addEventListener('blur', hideTip);
}
