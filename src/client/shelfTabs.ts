import type { Content } from '../sim/content.ts';
import { listShelfPages } from '../sim/shelfPages.ts';
import type { ShelfItem, ShopDef } from '../sim/trading.ts';
import type { Vec2 } from '../sim/world.ts';
import { create, markAsValue } from './elements.ts';
import { isInside } from './itemGrid.ts';

// The tabs over the shelf of a shop: its own goods, and then what the player sold, on as many pages as
// that takes.

/** One page of a shelf, and what its tab says. */
export interface ShelfTab {
    label: string;
    items: readonly ShelfItem[];
    /** Whether it has what the player sold, which its tab counts. */
    isSold: boolean;
}

/** The tabs of a shop, at least one. A shop that only buys has none for goods. */
export function listShelfTabs(
    content: Content,
    def: ShopDef,
    shelf: readonly ShelfItem[],
): ShelfTab[] {
    const { goods, sold } = listShelfPages(content, shelf);
    const label = 'bets' in def ? 'Bets' : def.stock || def.supplies ? 'Goods' : undefined;
    // An empty page of what was sold, if there is nothing else to show.
    const pages = label === undefined && sold.length === 0 ? [[]] : sold;
    return [
        ...(label === undefined ? [] : [{ label, items: goods, isSold: false }]),
        ...pages.map((items, index) => ({
            ...{ label: index === 0 ? 'Sold' : `${index + 1}`, items, isSold: true },
        })),
    ];
}

/** With more tabs than this, only the names fit. */
const MOST_COUNTED = 5;

/** Shows the tabs in a row of its own, which stays empty while there is only one. */
export function createShelfTabs(panel: HTMLElement, onChoose: (index: number) => void) {
    const row = create('tabs', panel);
    row.setAttribute('role', 'tablist');
    /**
     * What the player has had before their eyes, by id, so that a tab can tell of what is new on it.
     * Undefined for a shop that was only just opened, where nothing is news.
     */
    let seen: ReadonlySet<number> | undefined;
    // On the press, and without the panel hearing of it, which would sell what is held.
    row.addEventListener('pointerdown', (event) => {
        const tabs = [...row.children];
        const index = tabs.findIndex((tab) => tab.contains(event.target as Node));
        if (index < 0) return;
        event.stopPropagation();
        onChoose(index);
    });
    return {
        /** Whether a click there is for a tab. */
        isUnder: (pointer: Vec2): boolean =>
            [...row.children].some((tab) => isInside(pointer, tab.getBoundingClientRect())),
        /** Call for another shop. */
        startOver(): void {
            seen = undefined;
            row.replaceChildren();
        },
        draw(tabs: readonly ShelfTab[], shown: number): void {
            const before = seen;
            // What has left the shelf is news again once it is back.
            const now = new Set(
                tabs.flatMap(({ items }, index) =>
                    items
                        .map(({ item }) => item.id)
                        .filter((id) => !before || index === shown || before.has(id)),
                ),
            );
            seen = now;
            row.replaceChildren();
            row.toggleAttribute('data-many', tabs.length > MOST_COUNTED);
            if (tabs.length < 2) return;
            for (const [index, { label, items, isSold }] of tabs.entries()) {
                const tab = create('tab', row);
                tab.setAttribute('role', 'tab');
                tab.setAttribute('aria-selected', `${index === shown}`);
                tab.toggleAttribute('data-new', !items.every(({ item }) => now.has(item.id)));
                create('label', tab, label);
                if (isSold) markAsValue(create('count', tab, `${items.length}`));
            }
        },
    };
}
