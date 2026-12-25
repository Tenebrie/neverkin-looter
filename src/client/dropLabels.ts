import type { BodyDef, Item } from '../sim/items.ts';
import type { ShownRarity } from './shownRarity.ts';
import { getCount } from '../sim/stacks.ts';
import { getItemName } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDrop } from '../sim/loot.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { markAsAbout, ONLY_CLICKS, PANEL_SELECTOR } from './elements.ts';
import type { ItemTooltip } from './itemTooltip.ts';

export interface DropLabel {
    id: number;
    item: Item;
    text: string;
    /** Which colour its name is in. */
    rarity: ShownRarity;
    /** Its name has a colour of its own, as uniques have. */
    isUnique: boolean;
    /** It is a unique that nobody has discovered yet, see `ItemDrop.unidentified`. */
    unidentified?: ItemDrop['unidentified'];
    /** The window position of its bottom centre. */
    at: Vec2;
    /** The bag itself in the window: its middle, and how far it reaches. */
    bag: Vec2 & { radius: number };
    /** Somebody else's for now. */
    isReserved: boolean;
    /** Whose it is, while it is somebody else's. */
    owner?: string;
}

/** What a unique that nobody has discovered yet is called, until someone picks it up. */
export const UNIDENTIFIED_NAME = 'Unidentified unique';

/** What an item on the ground is called. */
export function getDropName(content: Content, { item, unidentified }: ItemDrop): string {
    if (unidentified) return UNIDENTIFIED_NAME;
    const [{ name }, count] = [getItemName(content, item), getCount(item)];
    return count > 1 ? `${name} × ${count}` : name;
}

/** The gap between labels that would cover each other. */
const GAP = 2;

type Box = Record<'left' | 'right' | 'top' | 'bottom', number>;

const isOverlapping = (a: Box, b: Box) =>
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const isInside = (at: Vec2, box: Box) =>
    at.x >= box.left && at.y >= box.top && at.x < box.right && at.y < box.bottom;

/** The id of the tooltip for what is on the ground. */
export const GROUND_TOOLTIP = 'ground-tooltip';

/** How far the tooltip stays from the edges of the window, above the skill bar and the hints. */
const CORNER = { right: 24, bottom: 128 };

/** The bottom right corner of the tooltip: that of the window, or beside the inventory if it is open. */
function getCorner(): Vec2 {
    const panel = document.querySelector('#inventory')?.getBoundingClientRect();
    const right = panel && panel.width > 0 ? panel.left - 8 : window.innerWidth - CORNER.right;
    return { x: right, y: window.innerHeight - CORNER.bottom };
}

/** Moves a box up until it covers none of the others. */
export function moveAbove(box: Box, others: readonly Box[]): void {
    const height = box.bottom - box.top;
    // Above one, it may cover another that it didn't before.
    for (;;) {
        const covered = others.find((other) => isOverlapping(box, other));
        if (!covered) return;
        box.bottom = covered.top - GAP;
        box.top = box.bottom - height;
    }
}

export interface DropLabelOptions {
    /** The pointer is on an enemy, who then takes the click rather than a bag. */
    isAiming?: boolean;
    /** The mouse is busy, such as attacking, so nothing here takes it until it is let go. */
    isBusy?: boolean;
    /** Clicks are meant for the fight, so nothing here takes them, and the names step back. */
    isFighting?: boolean;
    /** Only the one that the pointer is on shows its name. */
    isNameless?: boolean;
}

/**
 * Names of items on the ground, as in other games of the kind. Clicking one, or the bag that it
 * belongs to, picks it up. Those that
 * would cover each other are moved up until they don't, and those under a panel of the interface
 * are hidden, so that they never show through it. The pointer on one shows the item's tooltip,
 * above the label, so that a click on the label always reaches it.
 */
export function createDropLabels(
    host: HTMLElement,
    onClick: (id: number) => void,
    tooltip: ItemTooltip,
): {
    /**
     * `body` is the player's, which the tooltip says where the item goes on, and `wearer` the player,
     * which says which of its conditions hold.
     */
    show(
        labels: readonly DropLabel[],
        body: BodyDef | undefined,
        wearer?: Actor,
        options?: DropLabelOptions,
    ): void;
    /** The item whose name or bag the pointer is on, as of the last time they were shown. */
    readonly pointedAt: number | undefined;
} {
    const elements = new Map<number, HTMLButtonElement>();
    const layer = document.createElement('div');
    layer.id = 'drop-labels';
    host.append(layer);
    let pointer: Vec2 = { x: -1, y: -1 };
    let pointedAt: number | undefined;
    let lastWearer: Actor | undefined;
    window.addEventListener('pointermove', (event) => {
        pointer = { x: event.clientX, y: event.clientY };
    });
    return {
        get pointedAt() {
            return pointedAt;
        },
        show(labels, body, wearer, options = {}) {
            const { isAiming = false, isFighting = false, isNameless = false } = options;
            const isBusy = options.isBusy === true || isFighting;
            lastWearer = wearer;
            layer.toggleAttribute('data-busy', isBusy);
            layer.toggleAttribute('data-fighting', isFighting);
            layer.toggleAttribute('data-nameless', isNameless);
            const unused = new Set(elements.keys());
            const placed: Box[] = [];
            let hovered: { label: DropLabel; box: Box } | undefined;
            // A name goes before a bag that lies behind it.
            let onBag: typeof hovered;
            let toBag = Infinity;
            /** The one from before, if the pointer is still around it. Any other goes first. */
            let kept: typeof hovered;
            const panels =
                labels.length === 0
                    ? []
                    : [...document.querySelectorAll<HTMLElement>(PANEL_SELECTOR)]
                          // Their own tooltip would hide the name that it is shown for.
                          .filter(
                              (panel) =>
                                  panel.id !== GROUND_TOOLTIP &&
                                  panel.checkVisibility({
                                      opacityProperty: true,
                                      visibilityProperty: true,
                                  }),
                          )
                          .map((panel) => panel.getBoundingClientRect());
            // From the bottom of the screen up, so the nearest stay where they belong.
            for (const label of [...labels].sort((a, b) => b.at.y - a.at.y)) {
                const { id, text, at, isReserved, owner } = label;
                unused.delete(id);
                let element = elements.get(id);
                if (!element) {
                    element = document.createElement('button');
                    element.className = 'drop-label';
                    element.dataset.ui = ONLY_CLICKS;
                    element.addEventListener('pointerdown', (event) => {
                        if (event.button === 0) onClick(pointedAt ?? id);
                    });
                    layer.append(element);
                    elements.set(id, element);
                }
                const shown = owner === undefined ? text : `${text}\n${owner}`;
                if (element.dataset.shown !== shown) {
                    element.dataset.shown = shown;
                    if (label.unidentified) delete element.dataset.item;
                    else markAsAbout(element, 'item', label.item.kind);
                    element.textContent = text;
                    if (owner !== undefined) {
                        const whose = document.createElement('span');
                        whose.className = 'owner';
                        whose.textContent = owner;
                        element.append(whose);
                    }
                    // Inside the button, so that it is lit and clicked as one with the name.
                    const bag = document.createElement('span');
                    bag.className = 'bag';
                    element.append(bag);
                    const between = document.createElement('span');
                    between.className = 'between';
                    element.append(between);
                }
                const state = isReserved ? 'reserved' : 'free';
                if (element.dataset.state !== state) element.dataset.state = state;
                if (element.dataset.rarity !== label.rarity) element.dataset.rarity = label.rarity;
                element.classList.toggle('unique', label.isUnique);
                element.classList.toggle('unidentified', label.unidentified !== undefined);
                const [width, height] = [element.offsetWidth, element.offsetHeight];
                const box = {
                    left: at.x - width / 2,
                    right: at.x + width / 2,
                    top: 0,
                    bottom: at.y,
                };
                box.top = box.bottom - height;
                moveAbove(box, placed);
                placed.push(box);
                // Still placed, so that the others stay where they are when it shows again.
                const visibility = panels.some((panel) => isOverlapping(box, panel))
                    ? 'hidden'
                    : '';
                if (element.style.visibility !== visibility) element.style.visibility = visibility;
                const isNamed = !isNameless || id === pointedAt;
                if (isNamed && !visibility && !isBusy && isInside(pointer, box))
                    hovered = { label, box };
                const { x, y, radius } = label.bag;
                const away = Math.hypot(pointer.x - x, pointer.y - y);
                const isBagFree = !visibility && !isAiming && !isBusy;
                // Where several lie close together, the closest.
                if (isBagFree && away < Math.min(radius, toBag)) {
                    onBag = { label, box };
                    toBag = away;
                }
                const bag = element.querySelector<HTMLElement>('.bag');
                if (bag) {
                    const [left, top] = [x - radius - box.left, y - radius - box.top];
                    const place = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
                    if (bag.style.transform !== place) bag.style.transform = place;
                    const size = `${(radius * 2).toFixed(1)}px`;
                    if (bag.style.width !== size) bag.style.width = bag.style.height = size;
                    if (bag.hidden === isBagFree) bag.hidden = !isBagFree;
                }
                // Once pointed at, the corners between the name and the bag count as well.
                const around = {
                    left: Math.min(box.left, x - radius),
                    right: Math.max(box.right, x + radius),
                    top: Math.min(box.top, y - radius),
                    bottom: Math.max(box.bottom, y + radius),
                };
                const between = element.querySelector<HTMLElement>('.between');
                const isKept = isBagFree && id === pointedAt;
                if (between && between.hidden === isKept) between.hidden = !isKept;
                if (between && isKept) {
                    const [left, top] = [around.left - box.left, around.top - box.top];
                    between.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
                    between.style.width = `${(around.right - around.left).toFixed(1)}px`;
                    between.style.height = `${(around.bottom - around.top).toFixed(1)}px`;
                }
                if (isKept && isInside(pointer, around)) kept = { label, box };
                const transform = `translate(${box.left.toFixed(1)}px, ${box.top.toFixed(1)}px)`;
                if (element.style.transform !== transform) element.style.transform = transform;
            }
            for (const id of unused) {
                elements.get(id)?.remove();
                elements.delete(id);
            }
            hovered ??= onBag ?? kept;
            pointedAt = hovered?.label.id;
            for (const [id, element] of elements)
                element.classList.toggle('pointed-at', id === pointedAt);
            const under = hovered &&
                body && {
                    key: `${hovered.label.id}`,
                    item: hovered.label.item,
                    body,
                    corner: getCorner(),
                    ...(wearer && { wearer }),
                    getWearer: () => lastWearer,
                    ...(hovered.label.unidentified && { unidentified: hovered.label.unidentified }),
                };
            // What it was pinned for is gone, such as picked up.
            const { pinnedFor } = tooltip;
            if (pinnedFor !== undefined && !elements.has(Number(pinnedFor))) tooltip.hide();
            tooltip.update(under, pointer, !hovered);
        },
    };
}
