import type { BodyDef, Item } from '../sim/items.ts';
import type { Rarity } from '../sim/affixes.ts';
import { getItemName } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDrop } from '../sim/loot.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { markAsAbout, PANEL_SELECTOR } from './elements.ts';
import type { ItemTooltip } from './itemTooltip.ts';

export interface DropLabel {
    id: number;
    item: Item;
    text: string;
    /** Which colour its name is in. */
    rarity: Rarity;
    /** Its name has a colour of its own, as uniques have. */
    isUnique: boolean;
    /** It is a unique that nobody has discovered yet, see `ItemDrop.unidentified`. */
    unidentified?: ItemDrop['unidentified'];
    /** The window position of its bottom centre. */
    at: Vec2;
    /** Somebody else's for now. */
    isReserved: boolean;
    /** Whose it is, while it is somebody else's. */
    owner?: string;
}

/** What a unique that nobody has discovered yet is called, until someone picks it up. */
export const UNIDENTIFIED_NAME = 'Unidentified unique';

/** What an item on the ground is called. */
export const getDropName = (content: Content, { item, unidentified }: ItemDrop): string =>
    unidentified ? UNIDENTIFIED_NAME : getItemName(content, item).name;

/** The gap between labels that would cover each other. */
const GAP = 2;

type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

const isOverlapping = (a: Box, b: Box) =>
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const isInside = (at: Vec2, box: Box) =>
    at.x >= box.left && at.y >= box.top && at.x < box.right && at.y < box.bottom;

/**
 * Names of items on the ground, as in other games of the kind. Clicking one picks it up. Those that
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
    show(labels: readonly DropLabel[], body: BodyDef | undefined, wearer?: Actor): void;
} {
    const elements = new Map<number, HTMLButtonElement>();
    const layer = document.createElement('div');
    layer.id = 'drop-labels';
    host.append(layer);
    let pointer: Vec2 = { x: -1, y: -1 };
    window.addEventListener('pointermove', (event) => {
        pointer = { x: event.clientX, y: event.clientY };
    });
    return {
        show(labels, body, wearer) {
            const unused = new Set(elements.keys());
            const placed: Box[] = [];
            let hovered: { label: DropLabel; box: Box } | undefined;
            const panels =
                labels.length === 0
                    ? []
                    : [...document.querySelectorAll<HTMLElement>(PANEL_SELECTOR)]
                          .filter((panel) =>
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
                    element.dataset.ui = '';
                    element.addEventListener('pointerdown', (event) => {
                        if (event.button === 0) onClick(id);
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
                for (const other of placed) {
                    if (!isOverlapping(box, other)) continue;
                    box.bottom = other.top - GAP;
                    box.top = box.bottom - height;
                }
                placed.push(box);
                // Still placed, so that the others stay where they are when it shows again.
                const visibility = panels.some((panel) => isOverlapping(box, panel))
                    ? 'hidden'
                    : '';
                if (element.style.visibility !== visibility) element.style.visibility = visibility;
                if (!visibility && isInside(pointer, box)) hovered = { label, box };
                const transform = `translate(${box.left.toFixed(1)}px, ${box.top.toFixed(1)}px)`;
                if (element.style.transform !== transform) element.style.transform = transform;
            }
            for (const id of unused) {
                elements.get(id)?.remove();
                elements.delete(id);
            }
            const under = hovered &&
                body && {
                    key: `${hovered.label.id}`,
                    item: hovered.label.item,
                    body,
                    beside: hovered.box,
                    ...(wearer && { wearer }),
                    ...(hovered.label.unidentified && { unidentified: hovered.label.unidentified }),
                };
            // What it was pinned for is gone, such as picked up.
            const { pinnedFor } = tooltip;
            if (pinnedFor !== undefined && !elements.has(Number(pinnedFor))) tooltip.hide();
            tooltip.update(under, pointer, !hovered);
        },
    };
}
