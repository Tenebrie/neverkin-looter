import type { Content } from '../sim/content.ts';
import type { Turns } from '../sim/items.ts';
import { getCells, getItemDef, getSize } from '../sim/items.ts';
import { getItemPictureUrl } from './itemPictures.ts';

const SVG = 'http://www.w3.org/2000/svg';
/** The size of a cell in icons, see `ItemDef.icon`. */
const ICON_CELL = 24;
/** The gap around an item's shape, in icon units, so that neighbours stay apart. */
const INSET = 1.5;
/** How wide the outline of an item's shape is, in icon units. */
const EDGE_WIDTH = 1;
/**
 * Between a picture and the inside of its outline, in pixels on screen, so that its edges never
 * touch it. Pictures are trimmed tight.
 */
const PICTURE_GAP = 2;
/** How round the outer corners of an item's shape are, in pixels on screen, as the slots around it. */
const CORNER = 4;
/** How many pictures have been drawn, so that the ids of each one's backing and clip are its own. */
let pictures = 0;

/**
 * An item on its cells, turned: its picture if it has one, on a lighter backing so that dark items
 * stand out from the bag, or else its icon. `cellPixels` is how large a cell is on screen.
 */
export function createItemIcon(
    content: Content,
    kind: string,
    turns: Turns,
    cellPixels: number,
): SVGSVGElement {
    const def = getItemDef(content, kind);
    const picture = getItemPictureUrl(kind, def);
    const cells = getCells(def.shape);
    const { width, height } = getSize(cells);
    const [w, h] = [width * ICON_CELL, height * ICON_CELL];
    const svg = document.createElementNS(SVG, 'svg');
    const [boxW, boxH] = turns % 2 === 0 ? [w, h] : [h, w];
    svg.setAttribute('viewBox', `0 0 ${boxW} ${boxH}`);
    const group = document.createElementNS(SVG, 'g');
    const transforms = ['', `translate(${h} 0) rotate(90)`, `translate(${w} ${h}) rotate(180)`];
    group.setAttribute('transform', transforms[turns] ?? `translate(0 ${w}) rotate(270)`);
    // One shape: the cells touch inside it, and only its outer edges are drawn, a little inside.
    const has = (x: number, y: number) => cells.some(([cx, cy]) => cx === x && cy === y);
    let fill = '';
    let edges = '';
    const round = (CORNER * ICON_CELL) / cellPixels;
    for (const [x, y] of cells) {
        const left = x * ICON_CELL + (has(x - 1, y) ? 0 : INSET);
        const right = (x + 1) * ICON_CELL - (has(x + 1, y) ? 0 : INSET);
        const top = y * ICON_CELL + (has(x, y - 1) ? 0 : INSET);
        const bottom = (y + 1) * ICON_CELL - (has(x, y + 1) ? 0 : INSET);
        const isOuter = {
            ...{ left: !has(x - 1, y), right: !has(x + 1, y) },
            ...{ top: !has(x, y - 1), bottom: !has(x, y + 1) },
        };
        // Clockwise from the top left. Corners where two outer edges meet are round.
        const nw = isOuter.left && isOuter.top ? round : 0;
        const ne = isOuter.right && isOuter.top ? round : 0;
        const se = isOuter.right && isOuter.bottom ? round : 0;
        const sw = isOuter.left && isOuter.bottom ? round : 0;
        const arc = (radius: number, toX: number, toY: number) =>
            radius > 0 ? `A${radius} ${radius} 0 0 1 ${toX} ${toY}` : '';
        const corners = [
            { from: [right - ne, top], arc: arc(ne, right, top + ne) },
            { from: [right, bottom - se], arc: arc(se, right - se, bottom) },
            { from: [left + sw, bottom], arc: arc(sw, left, bottom - sw) },
            { from: [left, top + nw], arc: arc(nw, left + nw, top) },
        ];
        fill += `M${left + nw} ${top}${corners.map((one) => `L${one.from.join(' ')}${one.arc}`).join('')}Z`;
        for (const one of corners) if (one.arc) edges += `M${one.from.join(' ')}${one.arc}`;
        if (isOuter.left) edges += `M${left} ${top + nw}V${bottom - sw}`;
        if (isOuter.right) edges += `M${right} ${top + ne}V${bottom - se}`;
        if (isOuter.top) edges += `M${left + nw} ${top}H${right - ne}`;
        if (isOuter.bottom) edges += `M${left + sw} ${bottom}H${right - se}`;
    }
    const cellsPath = createSvgElement('path', { class: 'cells', d: fill }, group);
    createSvgElement('path', { class: 'edges', d: edges, 'stroke-width': `${EDGE_WIDTH}` }, group);
    svg.append(group);
    if (!picture) {
        // Overlapping parts of the path cut holes, for details.
        createSvgElement('path', { class: 'art', 'fill-rule': 'evenodd', d: def.icon }, group);
        return svg;
    }
    svg.setAttribute('class', 'pictured');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', def.image?.alt ?? def.name);
    // Lightest in the middle, behind the item, and fading towards the edges of its cells. The
    // picture stays on its cells, so that it leaves a free corner of its shape to a neighbour.
    const id = `item-picture-${pictures++}`;
    const defs = createSvgElement('defs', {}, svg);
    const backing = createSvgElement('radialGradient', { id: `${id}-backing` }, defs);
    createSvgElement('stop', { class: 'near', offset: '0' }, backing);
    createSvgElement('stop', { class: 'far', offset: '1' }, backing);
    createSvgElement(
        'path',
        { d: fill },
        createSvgElement('clipPath', { id: `${id}-cells` }, defs),
    );
    cellsPath.style.setProperty('fill', `url(#${id}-backing)`);
    // As deep as the outline reaches in, and a few pixels more, the same on every side.
    const pad = INSET + EDGE_WIDTH / 2 + (PICTURE_GAP * ICON_CELL) / cellPixels;
    const box = { x: `${pad}`, y: `${pad}`, width: `${w - 2 * pad}`, height: `${h - 2 * pad}` };
    const clip = { 'clip-path': `url(#${id}-cells)` };
    createSvgElement('image', { class: 'picture', href: picture, ...box, ...clip }, group);
    return svg;
}

/**
 * An item as worn: its picture, or else its icon, as large as its slot allows. The slot is its
 * frame, so it goes without the backing and edges of its cells.
 */
export function createWornPicture(content: Content, kind: string): HTMLElement | SVGSVGElement {
    const def = getItemDef(content, kind);
    const picture = getItemPictureUrl(kind, def);
    if (picture) {
        const image = document.createElement('img');
        image.className = 'picture';
        image.src = picture;
        image.alt = def.image?.alt ?? def.name;
        image.draggable = false;
        return image;
    }
    const { width, height } = getSize(getCells(def.shape));
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width * ICON_CELL} ${height * ICON_CELL}`);
    createSvgElement('path', { class: 'art', 'fill-rule': 'evenodd', d: def.icon }, svg);
    return svg;
}

/** An SVG element with these attributes, added to the end of its parent. */
function createSvgElement<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attributes: Readonly<Record<string, string>>,
    parent: Element,
): SVGElementTagNameMap[K] {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    parent.append(element);
    return element;
}
