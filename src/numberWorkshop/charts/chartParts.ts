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

/** What something is, as the game itself says it, and where the item workshop has it. */
export interface Card {
    draw: () => HTMLElement;
    workshop?: string;
}

interface TipContent {
    title: string;
    rows: readonly TipRow[];
    card?: Card | undefined;
}

const tip = make('div', { className: 'tip', attributes: { role: 'status' } });
tip.hidden = true;
/** A click keeps it open, so that what is in it can be clicked too. */
let isPinned = false;

function place(at: { x: number; y: number }): void {
    const { width, height } = tip.getBoundingClientRect();
    const fits = at.x + 16 + width < innerWidth;
    tip.style.left = `${Math.max(4, fits ? at.x + 16 : at.x - 16 - width)}px`;
    tip.style.top = `${Math.max(4, Math.min(innerHeight - height - 4, at.y - height / 2))}px`;
}

function fillTip({ title, rows, card }: TipContent): void {
    if (!tip.isConnected) document.body.append(tip);
    tip.replaceChildren(
        ...(title === '' ? [] : [make('strong', {}, title)]),
        ...rows.map(({ name, value, color }) => {
            const key = make('i');
            key.style.setProperty('--color', color ?? 'transparent');
            return make(
                'div',
                { className: 'row' },
                key,
                make('b', {}, value),
                make('span', {}, name),
            );
        }),
        ...(card ? [card.draw(), make('small', {}, 'Click to keep it open')] : []),
    );
    tip.hidden = false;
}

/** What it shows now, which stays as long as that is the same. */
let shown: Element | undefined;

export function showTip(title: string, rows: readonly TipRow[], at: { x: number; y: number }) {
    if (isPinned) return;
    shown = undefined;
    fillTip({ title, rows });
    place(at);
}

/** Closes it, unless a click keeps it open. */
export function hideTip(): void {
    if (isPinned) return;
    shown = undefined;
    tip.hidden = true;
}

export function closeTip(): void {
    isPinned = false;
    delete tip.dataset.pinned;
    hideTip();
}

function pinTip({ workshop }: Card): void {
    isPinned = true;
    tip.dataset.pinned = '';
    tip.querySelector('small')?.replaceChildren(
        ...(workshop === undefined
            ? []
            : [make('a', { href: workshop, target: '_blank' }, 'Open in the item workshop')]),
    );
}

window.addEventListener(
    'pointerdown',
    ({ target }) => {
        // Explanations of keywords that it opened stand beside it.
        const isInside =
            target instanceof Element && target.closest('.tip, #keyword-stack') !== null;
        if (isPinned && !isInside) closeTip();
    },
    { capture: true },
);
window.addEventListener('keydown', ({ code }) => {
    if (code === 'Escape') closeTip();
});

/** Shows a tip for as long as the pointer or the focus is on an element. A click keeps one with a card open. */
export function addTip(
    element: SVGElement | HTMLElement,
    title: string,
    rows: readonly TipRow[],
    card?: Card,
) {
    const show = (at: { x: number; y: number }) => {
        if (isPinned) return;
        if (shown !== element) fillTip({ title, rows, card });
        shown = element;
        place(at);
    };
    const showBeside = () => {
        const { right, top, height } = element.getBoundingClientRect();
        show({ x: right, y: top + height / 2 });
    };
    element.setAttribute('tabindex', '0');
    element.addEventListener('pointermove', (event) => {
        const { clientX, clientY } = event as PointerEvent;
        show({ x: clientX, y: clientY });
    });
    element.addEventListener('focus', () => {
        // A click gives the focus too, and shows it where the pointer is.
        if (element.matches(':focus-visible')) showBeside();
    });
    element.addEventListener('pointerleave', hideTip);
    element.addEventListener('blur', hideTip);
    if (!card) return;
    element.dataset.card = '';
    element.addEventListener('click', () => pinTip(card));
    element.addEventListener('keydown', (event) => {
        const { code } = event as KeyboardEvent;
        if (code !== 'Enter' && code !== 'Space') return;
        event.preventDefault();
        showBeside();
        pinTip(card);
    });
}
