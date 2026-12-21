import type { Content } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import type { BagItem, BagSpot, Inventory, ItemAction } from '../sim/inventory.ts';
import { BAG, findInTheWay, getCoveredCells, getSlotsFor } from '../sim/inventory.ts';
import type { BodyDef, Cell, Item, ItemDef, SlotDef, Turns } from '../sim/items.ts';
import { fitsSlot, getCells, getItemDef, getSize, getTurnsInSlot } from '../sim/items.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { INVENTORY } from './bindings.ts';
import { markAsPanel } from './elements.ts';
import { isTyping } from './input.ts';
import { getItemPictureUrl } from './itemPictures.ts';
import { appendKeywordText, getKeywords } from './keywords.ts';
import { listItemStats } from './statText.ts';
import { createRestPin } from './tooltipPin.ts';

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
/** Turn what is held, while the inventory is open, by quarter turns clockwise. */
const TURN_KEYS: Readonly<Record<string, number>> = { KeyQ: 3, KeyE: 1 };
/** How far to scroll to turn what is held, in pixels, and how often it can turn. */
const WHEEL_STEP = 40;
const TURN_MS = 160;
/** From the pointer to the item tooltip, in pixels. */
const TOOLTIP_OFFSET = 12;
/** How far from a pinned tooltip the pointer may stray between cells, and keep it, in pixels. */
const PINNED_SLACK = 24;

export interface InventoryPanel {
    readonly isOpen: boolean;
    toggle(): void;
    open(): void;
    /** Cheap to call every frame. */
    show(player: Actor): void;
}

const turn = (turns: Turns, by: number) => ((turns + by) % 4) as Turns;

/**
 * Where something held by its middle goes in the bag: on the cells nearest to where it is drawn,
 * which are those under its middle. `at` is the pointer, in cells from the bag's corner, and `size`
 * the item's as turned. A little past an edge, it stays in the bag.
 */
export function getSpotUnder(
    at: Vec2,
    size: { width: number; height: number },
    turns: Turns,
): BagSpot {
    const fit = (middle: number, wide: number, room: number) =>
        Math.max(0, Math.min(room - wide, Math.floor(middle - wide / 2 + 0.5)));
    return {
        x: fit(at.x, size.width, BAG.width),
        y: fit(at.y, size.height, BAG.height),
        turns,
    };
}

/** A box on screen, as `getBoundingClientRect` gives it. */
type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

/** How far past the bag's edges something held still goes into it, in cells. */
const BAG_REACH = 2;

const isInside = (at: Vec2, box: Box) =>
    at.x >= box.left && at.y >= box.top && at.x < box.right && at.y < box.bottom;

/**
 * Whether what is held under the pointer goes into the bag: over the bag, or a little past its edge
 * as long as it is on the panel and not over a slot. Anywhere else a click puts it elsewhere, so the
 * bag shows no place for it. `cell` is the size of a cell in pixels.
 */
export function isBagUnder(
    pointer: Vec2,
    bag: Box,
    panel: Box,
    cell: number,
    isOverSlot: boolean,
): boolean {
    if (isInside(pointer, bag)) return true;
    const reach = BAG_REACH * cell;
    const near = {
        left: bag.left - reach,
        top: bag.top - reach,
        right: bag.right + reach,
        bottom: bag.bottom + reach,
    };
    return !isOverSlot && isInside(pointer, panel) && isInside(pointer, near);
}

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
    for (const [x, y] of cells) {
        const left = x * ICON_CELL + (has(x - 1, y) ? 0 : INSET);
        const right = (x + 1) * ICON_CELL - (has(x + 1, y) ? 0 : INSET);
        const top = y * ICON_CELL + (has(x, y - 1) ? 0 : INSET);
        const bottom = (y + 1) * ICON_CELL - (has(x, y + 1) ? 0 : INSET);
        fill += `M${left} ${top}H${right}V${bottom}H${left}Z`;
        if (!has(x - 1, y)) edges += `M${left} ${top}V${bottom}`;
        if (!has(x + 1, y)) edges += `M${right} ${top}V${bottom}`;
        if (!has(x, y - 1)) edges += `M${left} ${top}H${right}`;
        if (!has(x, y + 1)) edges += `M${left} ${bottom}H${right}`;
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
function createWornPicture(content: Content, kind: string): HTMLElement | SVGSVGElement {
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

/**
 * The picture whose outline shows in a slot while it is empty, from the item its body names for it,
 * or nothing if it names none or that has no picture.
 */
export function getSilhouetteUrl(content: Content, slot: SlotDef): string | undefined {
    const kind = slot.silhouette;
    return kind === undefined ? undefined : getItemPictureUrl(kind, getItemDef(content, kind));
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

/**
 * Where an item goes on this body, such as `Worn as Hooves`. Slots of the same label, such as two
 * pairs of hooves, are named once. If this body can't wear it, where it goes on the others, such as
 * `Hooves`, which the tooltip shows in red as an unmet requirement. `bodies` are all of them.
 */
export function describeFit(
    def: Pick<ItemDef, 'wornOn' | 'fills'>,
    body: Pick<BodyDef, 'slots'>,
    bodies: readonly Pick<BodyDef, 'slots'>[],
): { text: string; fits: boolean } {
    const slots = body.slots.filter((slot) => fitsSlot(def, slot));
    const { fills = 1 } = def;
    if (slots.length < fills) {
        const elsewhere = bodies
            .map((other) => other.slots.filter((slot) => fitsSlot(def, slot)))
            .filter((found) => found.length >= fills);
        // Several at once, as the first body with enough of them names them.
        const [first] = elsewhere;
        if (fills > 1 && first) {
            const labels = first.slice(0, fills).map(({ label }) => label);
            return { text: labels.join(' and '), fits: false };
        }
        // What no body has yet is named after what it takes.
        const named = first ? elsewhere.flat().map(({ label }) => label) : [def.wornOn].flat();
        const labels = [...new Set(named)].map(
            (label) => label.charAt(0).toUpperCase() + label.slice(1),
        );
        return { text: labels.join(' or '), fits: false };
    }
    if (fills > 1) {
        const labels = slots.slice(0, fills).map(({ label }) => label);
        return { text: `Takes ${labels.join(' and ')}`, fits: true };
    }
    const labels = [...new Set(slots.map(({ label }) => label))];
    return { text: `Worn as ${labels.join(' or ')}`, fits: true };
}

/**
 * Its tooltip. A header with its picture on the left, and its name, where it goes on this body and
 * its base values to the right; below a line, what it does beyond them and its story.
 */
function describeItem(content: Content, body: BodyDef, item: Item): HTMLElement {
    const def = getItemDef(content, item.kind);
    const tooltip = document.createElement('div');
    const line = (className: string, text: string, parent: HTMLElement) => {
        const element = document.createElement('div');
        element.className = className;
        element.textContent = text;
        parent.append(element);
        return element;
    };
    const header = document.createElement('div');
    header.className = 'header';
    tooltip.append(header);
    const picture = getItemPictureUrl(item.kind, def);
    if (picture) {
        tooltip.className = 'pictured';
        const image = document.createElement('img');
        image.className = 'picture';
        image.src = picture;
        image.alt = def.image?.alt ?? def.name;
        header.append(image);
    }
    const heading = document.createElement('div');
    heading.className = 'heading';
    header.append(heading);
    // What does more than its stats stands out.
    line(def.effect ? 'name curio' : 'name', def.name, heading);
    const bodies = Object.values(content.actors).flatMap((actor) => actor.body ?? []);
    const fit = describeFit(def, body, bodies);
    line(fit.fits ? 'fit' : 'fit unfit', fit.text, heading);
    const stats = document.createElement('div');
    stats.className = 'stats';
    const keywords = getKeywords(content);
    const stat = (name: string, value: string) => {
        const [label, amount] = [document.createElement('span'), document.createElement('span')];
        appendKeywordText(label, name, keywords);
        appendKeywordText(amount, value, keywords);
        amount.className = 'value';
        stats.append(label, amount);
    };
    for (const [name, value] of listItemStats(content, def)) stat(name, value);
    if (stats.childElementCount > 0) heading.append(stats);
    // Rolled affixes will go here too, before the effect.
    if (!def.effect && !def.flavor) return tooltip;
    const details = document.createElement('div');
    details.className = 'details';
    tooltip.append(details);
    if (def.effect) appendKeywordText(line('effect', '', details), def.effect, keywords);
    if (def.flavor) line('flavor', def.flavor, details);
    return tooltip;
}

/**
 * The bag and what the player wears, in slots laid out as their body says. Items can be picked up, turned,
 * put down, worn and dropped, as in other games of the kind.
 */
export function createInventoryPanel(
    host: HTMLElement,
    content: Content,
    act: (action: ItemAction) => void,
): InventoryPanel {
    const create = <K extends keyof HTMLElementTagNameMap>(
        tag: K,
        className: string,
        parent: HTMLElement,
    ) => {
        const element = document.createElement(tag);
        element.className = className;
        parent.append(element);
        return element;
    };
    // Clicks outside the panel while holding something drop it.
    const catcher = create('div', '', host);
    catcher.id = 'item-catcher';
    catcher.dataset.ui = '';
    catcher.hidden = true;
    const panel = create('div', '', host);
    panel.id = 'inventory';
    panel.dataset.ui = '';
    markAsPanel(panel);
    panel.hidden = true;
    const title = create('div', 'title', panel);
    title.textContent = 'Inventory';
    const doll = create('div', 'doll', panel);
    // As tall for every body, so that the panel and its cells keep their size between characters.
    const dollHeight = Math.max(
        0,
        ...Object.values(content.actors).flatMap(({ body }) => (body ? [body.size.height] : [])),
    );
    host.ownerDocument.documentElement.style.setProperty('--doll-height', `${dollHeight}`);
    const bag = create('div', 'bag', panel);
    bag.style.setProperty('--width', `${BAG.width}`);
    bag.style.setProperty('--height', `${BAG.height}`);
    const help = create('div', 'help', panel);
    help.textContent = `Q and E or scroll to turn what you hold · ${INVENTORY.map(({ label }) => label).join(' or ')} to close`;
    const heldIcon = create('div', '', host);
    heldIcon.id = 'held-item';
    heldIcon.hidden = true;
    const tooltip = create('div', 'tooltip', host);
    tooltip.id = 'item-tooltip';
    markAsPanel(tooltip);
    tooltip.hidden = true;
    // It follows the pointer and lets it through, until the pointer rests on an item. Then it pins,
    // and takes the pointer, so that its keywords can be clicked.
    tooltip.dataset.ui = '';
    tooltip.dataset.keywords = '';
    const pin = createRestPin();
    /** What the tooltip is pinned for, as a key like `tooltipFor`. */
    let pinnedFor: string | undefined;

    let isOpen = false;
    let pointer: Vec2 = { x: 0, y: 0 };
    let player: Actor | undefined;
    let body: BodyDef | undefined;
    let inventory: Inventory | undefined;
    /** How the held item is turned, by its id. It is held by its middle. */
    let grip: { id: number; turns: Turns } | undefined;
    /** How items about to be picked up are turned, by their ids. */
    const nextTurns = new Map<number, Turns>();
    /** Bag items by the cells they cover, as `y * BAG.width + x`. */
    let occupants = new Map<number, BagItem>();
    const slotElements = new Map<string, HTMLElement>();
    let shownBody: BodyDef | undefined;
    let shownInventory: Inventory | undefined;
    let shownHeld: string | undefined;
    let stowAsked: number | undefined;
    let tooltipFor: string | undefined;

    const cellSize = () => bag.getBoundingClientRect().width / BAG.width;

    /** How far the pointer is from an element, in pixels. Zero on it. */
    const getDistanceTo = (element: HTMLElement) => {
        const rect = element.getBoundingClientRect();
        return Math.hypot(
            Math.max(rect.left - pointer.x, 0, pointer.x - rect.right),
            Math.max(rect.top - pointer.y, 0, pointer.y - rect.bottom),
        );
    };

    const unpin = () => {
        pin.unpin();
        pinnedFor = undefined;
        delete tooltip.dataset.pinned;
    };

    const getBagCell = (): Cell | undefined => {
        const rect = bag.getBoundingClientRect();
        const size = cellSize();
        const x = Math.floor((pointer.x - rect.left) / size);
        const y = Math.floor((pointer.y - rect.top) / size);
        // Held a little past its edge, something still goes in the bag, but not when it is over a
        // slot, which takes what is held, nor off the panel, where it is dropped.
        const isUnder = grip
            ? isBagUnder(pointer, rect, panel.getBoundingClientRect(), size, !!getSlotUnder())
            : isInside(pointer, rect);
        return isUnder ? [x, y] : undefined;
    };

    const getSlotUnder = (): SlotDef | undefined =>
        body?.slots.find(({ name }) => {
            const rect = slotElements.get(name)?.getBoundingClientRect();
            return rect && isInside(pointer, rect);
        });

    /** The size of what is held, as turned. */
    const getHeldSize = () => {
        const held = inventory?.held;
        if (!held || !grip) return undefined;
        return getSize(getCells(getItemDef(content, held.kind).shape, grip.turns));
    };

    /** Where the held item would go in the bag, by its middle, which is under the pointer. */
    const getSpot = (): BagSpot | undefined => {
        const size = getHeldSize();
        if (!size || !grip) return undefined;
        const rect = bag.getBoundingClientRect();
        const at = {
            x: (pointer.x - rect.left) / cellSize(),
            y: (pointer.y - rect.top) / cellSize(),
        };
        return getSpotUnder(at, size, grip.turns);
    };

    const drawBag = () => {
        for (const element of [...bag.querySelectorAll('.item')]) element.remove();
        occupants = new Map();
        for (const placed of inventory?.bag ?? []) {
            const def = getItemDef(content, placed.item.kind);
            const element = create('div', 'item', bag);
            const turned = getSize(getCells(def.shape, placed.turns));
            element.style.setProperty('--x', `${placed.x}`);
            element.style.setProperty('--y', `${placed.y}`);
            element.style.setProperty('--w', `${turned.width}`);
            element.style.setProperty('--h', `${turned.height}`);
            element.append(createItemIcon(content, placed.item.kind, placed.turns, cellSize()));
            for (const [x, y] of getCoveredCells(content, placed.item, placed))
                occupants.set(y * BAG.width + x, placed);
        }
    };

    const drawDoll = () => {
        doll.replaceChildren();
        slotElements.clear();
        if (!body) return;
        doll.style.setProperty('--width', `${body.size.width}`);
        doll.style.setProperty('--height', `${dollHeight}`);
        // A shorter body in the middle.
        const top = (dollHeight - body.size.height) / 2;
        for (const slot of body.slots) {
            const element = create('div', 'slot', doll);
            element.dataset.slot = slot.name;
            element.style.setProperty('--x', `${slot.at.x}`);
            element.style.setProperty('--y', `${slot.at.y + top}`);
            element.style.setProperty('--w', `${slot.size.width}`);
            element.style.setProperty('--h', `${slot.size.height}`);
            element.setAttribute('aria-label', slot.label);
            // While empty, the outline of what goes there, or else its name.
            const silhouette = getSilhouetteUrl(content, slot);
            if (silhouette)
                create('div', 'silhouette', element).style.maskImage = `url("${silhouette}")`;
            else create('span', 'label', element).textContent = slot.label;
            slotElements.set(slot.name, element);
        }
    };

    const drawWorn = () => {
        for (const [name, element] of slotElements) {
            const item = inventory?.worn[name];
            element.querySelector('.worn')?.remove();
            element.dataset.state = item ? 'worn' : 'empty';
            // Its name, for a slot that shows an outline, but not over the tooltip of what is worn.
            const label = body?.slots.find((slot) => slot.name === name)?.label;
            if (item || label === undefined) element.removeAttribute('title');
            else element.title = label;
            if (!item) continue;
            const first = Object.keys(inventory?.worn ?? {}).find(
                (other) => inventory?.worn[other]?.id === item.id,
            );
            // The other hand only shows the two-handed weapon in the first.
            if (first !== name) element.dataset.state = 'echo';
            // At its size in the bag, turned if it only fits so.
            const def = getItemDef(content, item.kind);
            const size = getSize(getCells(def.shape));
            const slot = body?.slots.find((one) => one.name === name);
            const worn = createWornPicture(content, item.kind);
            worn.classList.add('worn');
            worn.style.setProperty('--item-w', `${size.width}`);
            worn.style.setProperty('--item-h', `${size.height}`);
            worn.style.setProperty('--turns', `${(slot && getTurnsInSlot(def, slot)) ?? 0}`);
            element.append(worn);
        }
    };

    /** Shows where the held item would go, and what is under the pointer. */
    const drawHover = () => {
        for (const element of [...bag.querySelectorAll('.preview')]) element.remove();
        for (const element of slotElements.values()) delete element.dataset.drop;
        const held = inventory?.held;
        const cell = isOpen ? getBagCell() : undefined;
        const slot = isOpen ? getSlotUnder() : undefined;
        const size = getHeldSize();
        if (held && size) {
            heldIcon.style.left = `${pointer.x - (size.width / 2) * cellSize()}px`;
            heldIcon.style.top = `${pointer.y - (size.height / 2) * cellSize()}px`;
            heldIcon.style.setProperty('--w', `${size.width}`);
            heldIcon.style.setProperty('--h', `${size.height}`);
            const spot = cell && getSpot();
            if (spot && inventory) {
                const inTheWay = findInTheWay(content, inventory.bag, held, spot);
                const state =
                    !inTheWay || inTheWay.length > 1
                        ? 'blocked'
                        : inTheWay.length === 1
                          ? 'swap'
                          : 'free';
                for (const [x, y] of getCoveredCells(content, held, spot)) {
                    if (x < 0 || y < 0 || x >= BAG.width || y >= BAG.height) continue;
                    const preview = create('div', 'preview', bag);
                    preview.dataset.state = state;
                    preview.style.setProperty('--x', `${x}`);
                    preview.style.setProperty('--y', `${y}`);
                }
            }
            if (slot && body && inventory) {
                const fits = getSlotsFor(content, body, inventory, held, slot.name);
                const element = slotElements.get(slot.name);
                if (element) element.dataset.drop = fits ? 'free' : 'blocked';
            }
        }
        // What the pointer is on, when the hand is free.
        const hovered = held
            ? undefined
            : ((cell && occupants.get(cell[1] * BAG.width + cell[0])?.item) ??
              (slot && inventory?.worn[slot.name]));
        const key = hovered && `${hovered.id}@${slot?.name ?? ''}`;
        if (pinnedFor !== undefined) {
            // Pinned, it stays while the pointer is on it or its item, or in between, and while it
            // explains a keyword. Another item or cell is somewhere else.
            const isBetween = !cell && !slot && getDistanceTo(tooltip) <= PINNED_SLACK;
            const isOnIt = getDistanceTo(tooltip) === 0 || key === pinnedFor || isBetween;
            if (!held && (isOnIt || tooltip.dataset.held !== undefined)) return;
            unpin();
        }
        if (key !== tooltipFor) {
            tooltipFor = key;
            tooltip.hidden = !hovered;
            if (hovered && body) tooltip.replaceChildren(describeItem(content, body, hovered));
        }
        if (pin.update(key, performance.now())) {
            pinnedFor = key;
            tooltip.dataset.pinned = '';
            return;
        }
        if (!hovered) return;
        // Close to the pointer, so that it is a short way to its keywords once it pins.
        const { width, height } = tooltip.getBoundingClientRect();
        const left = Math.min(pointer.x + TOOLTIP_OFFSET, window.innerWidth - width - 8);
        tooltip.style.left = `${Math.max(8, left < pointer.x ? pointer.x - width - TOOLTIP_OFFSET : left)}px`;
        const top = Math.min(pointer.y + TOOLTIP_OFFSET, window.innerHeight - height - 8);
        tooltip.style.top = `${Math.max(8, top)}px`;
    };

    /** Turns what is held clockwise, by quarter turns. */
    const rotate = (by = 1) => {
        for (let turn = 0; turn < by; turn++) rotateOnce();
    };

    // Around its middle, which stays under the pointer.
    const rotateOnce = () => {
        if (!grip || !inventory?.held) return;
        grip = { ...grip, turns: turn(grip.turns, 1) };
        shownHeld = undefined;
    };

    /** `isQuick` is a right click, or a click with Shift for trackpads without one. */
    const click = (isQuick: boolean) => {
        if (!inventory || !body) return;
        const { held } = inventory;
        if (isQuick && held) {
            rotate();
            return;
        }
        const cell = getBagCell();
        const slot = getSlotUnder();
        if (cell) {
            const spot = getSpot();
            if (held && spot) {
                const inTheWay = findInTheWay(content, inventory.bag, held, spot);
                if (!inTheWay || inTheWay.length > 1) return;
                const [swapped] = inTheWay;
                if (swapped) nextTurns.set(swapped.item.id, swapped.turns);
                act({ type: 'put', spot });
                return;
            }
            const occupant = occupants.get(cell[1] * BAG.width + cell[0]);
            if (!occupant) return;
            if (isQuick) {
                act({ type: 'equip', item: occupant.item.id });
                return;
            }
            nextTurns.set(occupant.item.id, occupant.turns);
            act({ type: 'take', item: occupant.item.id });
            return;
        }
        if (!slot) return;
        if (held) {
            act({ type: 'wear', slot: slot.name });
            return;
        }
        const worn = inventory.worn[slot.name];
        if (!worn) return;
        act(isQuick ? { type: 'unequip', slot: slot.name } : { type: 'take', item: worn.id });
    };

    window.addEventListener('pointermove', (event) => {
        pointer = { x: event.clientX, y: event.clientY };
        if (isOpen) drawHover();
    });
    const isQuick = (event: PointerEvent) => event.button === 2 || event.shiftKey;
    panel.addEventListener('pointerdown', (event) => click(isQuick(event)));
    catcher.addEventListener('pointerdown', (event) => {
        if (isQuick(event)) rotate();
        else act({ type: 'drop' });
    });
    // Trackpads send many small steps, so it takes a few to turn once.
    let scrolled = 0;
    let lastTurn = 0;
    window.addEventListener(
        'wheel',
        (event) => {
            if (!isOpen || !inventory?.held) return;
            scrolled += event.deltaY;
            if (Math.abs(scrolled) < WHEEL_STEP || event.timeStamp - lastTurn < TURN_MS) return;
            scrolled = 0;
            lastTurn = event.timeStamp;
            rotate();
        },
        { passive: true },
    );

    // The gap around pictures is in pixels, and cells change size with the window.
    window.addEventListener('resize', () => {
        shownInventory = undefined;
        shownHeld = undefined;
    });

    const setOpen = (open: boolean) => {
        isOpen = open;
        panel.hidden = !open;
        if (!open) {
            tooltip.hidden = true;
            tooltipFor = undefined;
            unpin();
        }
    };
    // Escape closes the inventory before it opens the menu, and Q and E turn what is held rather
    // than using skills.
    window.addEventListener(
        'keydown',
        (event) => {
            if (!isOpen || isTyping(event)) return;
            if (event.code === 'Escape') setOpen(false);
            else if (event.code in TURN_KEYS && inventory?.held) {
                if (!event.repeat) rotate(TURN_KEYS[event.code]);
            } else return;
            event.stopImmediatePropagation();
        },
        { capture: true },
    );

    return {
        get isOpen() {
            return isOpen;
        },
        toggle: () => setOpen(!isOpen),
        open: () => setOpen(true),
        show(shown) {
            player = shown;
            body = getActorDef(content, player.kind).body;
            inventory = player.inventory;
            const held = inventory?.held;
            if (held?.id !== grip?.id) {
                grip = held && { id: held.id, turns: nextTurns.get(held.id) ?? 0 };
                nextTurns.clear();
            }
            // Nothing stays in hand with the panel closed.
            if (!isOpen && held && stowAsked !== held.id) {
                stowAsked = held.id;
                act({ type: 'stow' });
            }
            catcher.hidden = !isOpen || !held;
            heldIcon.hidden = !isOpen || !held;
            // Only open, where cells have a size.
            const heldKey = isOpen && held && grip ? `${held.id}@${grip.turns}` : undefined;
            if (heldKey !== shownHeld) {
                shownHeld = heldKey;
                heldIcon.replaceChildren(
                    ...(heldKey !== undefined && held && grip
                        ? [createItemIcon(content, held.kind, grip.turns, cellSize())]
                        : []),
                );
            }
            if (!isOpen) return;
            if (body !== shownBody) {
                shownBody = body;
                drawDoll();
                shownInventory = undefined;
            }
            if (inventory !== shownInventory) {
                shownInventory = inventory;
                drawBag();
                drawWorn();
                // It may be about something that moved.
                tooltipFor = 'stale';
            }
            drawHover();
        },
    };
}
