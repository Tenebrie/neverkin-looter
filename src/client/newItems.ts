import type { Inventory } from '../sim/inventory.ts';
import { getWornItems } from '../sim/inventory.ts';
import type { Item } from '../sim/items.ts';

/**
 * Which items came into the bag since the player last pointed at them. What was there from the start is
 * not new, nor is what they put there themselves, from their hand, their body or what is open beside it.
 */
export function createNewItems() {
    const fresh = new Set<number>();
    /** What they had when last asked, by id. */
    let known: Set<number> | undefined;
    let last: Inventory | undefined;
    return {
        /** Cheap to call every frame. `beside` is what lies in the locker or on the shelf that is open. */
        update(inventory: Inventory | undefined, beside: readonly Item[] = []): void {
            if (inventory && inventory !== last) {
                const { bag, held } = inventory;
                const inBag = bag.map(({ item }) => item.id);
                const elsewhere = [...getWornItems(inventory), ...(held ? [held] : [])];
                if (known) for (const id of inBag) if (!known.has(id)) fresh.add(id);
                known = new Set([...inBag, ...elsewhere.map(({ id }) => id)]);
                for (const id of fresh) if (!inBag.includes(id)) fresh.delete(id);
            }
            last = inventory;
            // They can take it from there next.
            for (const { id } of beside) known?.add(id);
        },
        /** The player has pointed at it. */
        see: (id: number): boolean => fresh.delete(id),
        has: (id: number): boolean => fresh.has(id),
        /** Another character has other things. */
        startOver(): void {
            fresh.clear();
            known = last = undefined;
        },
    };
}
