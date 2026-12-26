import { getCount } from '../sim/stacks.ts';
import type { Content } from '../sim/content.ts';
import { listAllBodies } from '../sim/content.ts';
import type { BagItem, BagSpot, Storage } from '../sim/inventory.ts';
import { findInTheWay, getCoveredCells, STORAGES } from '../sim/inventory.ts';
import type { BodyDef, Item, Turns } from '../sim/items.ts';
import { getCells, getItemDef, getSize } from '../sim/items.ts';
import type { Vec2 } from '../sim/world.ts';
import { create, markAsAbout } from './elements.ts';
import { createItemIcon } from './itemIcon.ts';
import { getShownRarity } from './shownRarity.ts';
import { describeFit } from './itemTooltip.ts';

/**
 * Where something held by its middle goes in a grid: on the cells nearest to where it is drawn,
 * which are those under its middle. `at` is the pointer, in cells from the grid's corner, and `size`
 * the item's as turned. A little past an edge, it stays in the grid.
 */
export function getSpotUnder(
    grid: { width: number; height: number },
    at: Vec2,
    size: { width: number; height: number },
    turns: Turns,
): BagSpot {
    const fit = (middle: number, wide: number, room: number) =>
        Math.max(0, Math.min(room - wide, Math.floor(middle - wide / 2 + 0.5)));
    return {
        x: fit(at.x, size.width, grid.width),
        y: fit(at.y, size.height, grid.height),
        turns,
    };
}

/** A box on screen, as `getBoundingClientRect` gives it. */
type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

/** How far past a grid's edges something held still goes into it, in cells. */
const GRID_REACH = 2;

export const isInside = (at: Vec2, box: Box) =>
    at.x >= box.left && at.y >= box.top && at.x < box.right && at.y < box.bottom;

/**
 * Whether what is held under the pointer goes into a grid: over the grid, or a little past its edge
 * as long as it is on its panel and not over a slot. Anywhere else a click puts it elsewhere, so the
 * grid shows no place for it. `cell` is the size of a cell in pixels.
 */
export function isGridUnder(
    pointer: Vec2,
    grid: Box,
    panel: Box,
    cell: number,
    isOverSlot: boolean,
): boolean {
    if (isInside(pointer, grid)) return true;
    const reach = GRID_REACH * cell;
    const near = {
        left: grid.left - reach,
        top: grid.top - reach,
        right: grid.right + reach,
        bottom: grid.bottom + reach,
    };
    return !isOverSlot && isInside(pointer, panel) && isInside(pointer, near);
}

export type ItemGrid = ReturnType<typeof createItemGrid>;

/** Adds something to an item in a grid, such as its price. */
type Decorate<Placed extends BagItem> = (element: HTMLElement, one: Placed) => void;

/** Shows the cells of a bag, a locker or a shelf with the items in them. Whoever owns it handles the clicks. */
export function createItemGrid(panel: HTMLElement, content: Content, storage: Storage) {
    const { width, height } = STORAGES[storage];
    const element = create(`grid ${storage}`, panel);
    element.style.setProperty('--width', `${width}`);
    element.style.setProperty('--height', `${height}`);
    const bodies = listAllBodies(content);
    let placed: readonly BagItem[] = [];
    /** The items by the cells they cover, as `y * width + x`. */
    const occupants = new Map<number, BagItem>();
    /** What shows each item, by its id. */
    const elements = new Map<number, HTMLElement>();

    /** Where the pointer is, in cells from the corner. */
    const toCells = (pointer: Vec2): Vec2 => {
        const { left, top } = element.getBoundingClientRect();
        const size = getCellSize();
        return { x: (pointer.x - left) / size, y: (pointer.y - top) / size };
    };
    /** In pixels. Only while it is shown. */
    const getCellSize = () => element.getBoundingClientRect().width / width;

    return {
        storage,
        getCellSize,
        /** Whether a click there is for this grid, see `isGridUnder`. */
        isUnder(pointer: Vec2, isHolding: boolean, isOverSlot: boolean): boolean {
            const box = element.getBoundingClientRect();
            if (!isHolding) return isInside(pointer, box);
            return isGridUnder(
                pointer,
                box,
                panel.getBoundingClientRect(),
                getCellSize(),
                isOverSlot,
            );
        },
        getItemAt(pointer: Vec2): BagItem | undefined {
            const { x, y } = toCells(pointer);
            if (x < 0 || x >= width) return undefined;
            return occupants.get(Math.floor(y) * width + Math.floor(x));
        },
        /** Where something held by its middle would go, and what is in its way there. */
        getSpotFor(pointer: Vec2, held: Item, turns: Turns) {
            const size = getSize(getCells(getItemDef(content, held.kind).shape, turns));
            const spot: BagSpot = getSpotUnder({ width, height }, toCells(pointer), size, turns);
            return { spot, inTheWay: findInTheWay(content, storage, placed, held, spot) };
        },
        /** `body` is that of whoever looks, to mark what they can't wear. */
        draw<Placed extends BagItem>(
            now: readonly Placed[],
            body: BodyDef | undefined,
            decorate?: Decorate<Placed>,
        ): void {
            placed = now;
            for (const old of [...element.querySelectorAll('.item')]) old.remove();
            occupants.clear();
            elements.clear();
            for (const one of now) {
                const def = getItemDef(content, one.item.kind);
                const item = create('item', element);
                elements.set(one.item.id, item);
                item.dataset.rarity = getShownRarity(content, one.item);
                markAsAbout(item, 'item', one.item.kind);
                if (body && !describeFit(def, body, bodies).fits) item.dataset.unfit = '';
                const turned = getSize(getCells(def.shape, one.turns));
                item.style.setProperty('--x', `${one.x}`);
                item.style.setProperty('--y', `${one.y}`);
                item.style.setProperty('--w', `${turned.width}`);
                item.style.setProperty('--h', `${turned.height}`);
                item.append(createItemIcon(content, one.item.kind, one.turns, getCellSize()));
                const count = getCount(one.item);
                if (count > 1) create('count', item, `${count}`);
                decorate?.(item, one);
                for (const [x, y] of getCoveredCells(content, one.item, one))
                    occupants.set(y * width + x, one);
            }
        },
        clearPreview(): void {
            for (const old of [...element.querySelectorAll('.preview')]) old.remove();
        },
        /** Fades an item that is in hand, but still belongs here. */
        markLifted(id: number | undefined): void {
            for (const [one, item] of elements) item.toggleAttribute('data-lifted', one === id);
        },
        /** Fades all but these, by their ids, as a click would do nothing with the others. */
        markUsable(ids: ReadonlySet<number> | undefined): void {
            for (const [one, item] of elements)
                item.toggleAttribute('data-useless', ids !== undefined && !ids.has(one));
        },
        /** Marks what is new here, by whether something with this id is. */
        markNew(isNew: (id: number) => boolean): void {
            for (const [one, item] of elements) item.toggleAttribute('data-new', isNew(one));
        },
        /** Makes an item flash up, as it turns out to be of a rarity. Nothing if it isn't here. */
        flash(id: number, rarity: string): void {
            const item = elements.get(id);
            if (!item) return;
            const light = create('flash', item);
            light.dataset.rarity = rarity;
            light.addEventListener('animationend', () => light.remove());
        },
        /** Marks the cells that something held would take. `isAllowed` is whether it may go there at all. */
        preview(pointer: Vec2, held: Item, turns: Turns, isAllowed: boolean): void {
            const { spot, inTheWay } = this.getSpotFor(pointer, held, turns);
            const states = ['free', 'swap'] as const;
            const state = (isAllowed && inTheWay && states[inTheWay.length]) || 'blocked';
            for (const [x, y] of getCoveredCells(content, held, spot)) {
                if (x < 0 || y < 0 || x >= width || y >= height) continue;
                const cell = create('preview', element);
                cell.dataset.state = state;
                cell.style.setProperty('--x', `${x}`);
                cell.style.setProperty('--y', `${y}`);
            }
        },
    };
}
