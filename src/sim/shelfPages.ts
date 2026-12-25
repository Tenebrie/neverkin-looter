import type { Content } from './content.ts';
import type { BagSpot } from './inventory.ts';
import { findInTheWay, findRoom } from './inventory.ts';
import type { Item } from './items.ts';
import type { ShelfItem } from './trading.ts';

// A shelf has pages: one for what the shop put there, and as many as it takes for what the player sold.
// Which page something is on is worked out rather than kept, from who put it there, where it lies and
// what was sold before it.

/** What is on a shelf, by page. */
export interface ShelfPages {
    /** The shop's own, or what a gambler takes bets on. */
    goods: readonly ShelfItem[];
    /** What the player sold or gave back. None of these is empty. */
    sold: readonly (readonly ShelfItem[])[];
}

const isSold = ({ from }: ShelfItem): boolean => from === 'player' || from === 'returned';

/**
 * The pages of a shelf. What was sold is on the first page where nothing sold before it is in the way, so
 * what is bought back makes room for something from a later page, and no page is ever left empty.
 */
export function listShelfPages(content: Content, shelf: readonly ShelfItem[]): ShelfPages {
    const sold: ShelfItem[][] = [];
    for (const one of shelf.filter(isSold)) {
        const page = sold.find(
            (page) => findInTheWay(content, 'shelf', page, one.item, one)?.length === 0,
        );
        if (page) page.push(one);
        else sold.push([one]);
    }
    return { goods: shelf.filter((one) => !isSold(one)), sold };
}

/** Where something that is sold goes: the first room on the pages of what was sold, or a new page's corner. */
export function findSoldSpot(content: Content, shelf: readonly ShelfItem[], item: Item): BagSpot {
    for (const page of listShelfPages(content, shelf).sold) {
        const spot = findRoom(content, 'shelf', page, item);
        if (spot) return spot;
    }
    return { x: 0, y: 0, turns: 0 };
}
