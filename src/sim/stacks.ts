import type { Content } from './content.ts';
import type { BagItem } from './inventory.ts';
import type { Item } from './items.ts';
import { getItemDef } from './items.ts';

// Items that lie on top of each other. Those of a kind that stacks are all alike, so that only their
// number matters.

export const getCount = ({ count = 1 }: Pick<Item, 'count'>): number => count;

/** The same stack with another number of items. One alone has no count. */
export function withCount(item: Item, count: number): Item {
    const one = { ...item, count };
    if (count === 1) delete (one as Partial<typeof one>).count;
    return one;
}

/** Puts as much of an item as there is room for on another. `left` is what there was none for. */
export function pour(content: Content, from: Item, onto: Item): { onto: Item; left?: Item } {
    const most = getItemDef(content, onto.kind).memento?.stack ?? 1;
    const moved = Math.min(getCount(from), most - getCount(onto));
    if (from.kind !== onto.kind || moved <= 0) return { onto, left: from };
    const left = getCount(from) - moved;
    return {
        onto: withCount(onto, getCount(onto) + moved),
        ...(left > 0 && { left: withCount(from, left) }),
    };
}

/** The same with all that lies somewhere, the first ones first. */
export function pourOnAll(
    content: Content,
    from: Item,
    placed: readonly BagItem[],
): { placed: readonly BagItem[]; left?: Item } {
    if (!getItemDef(content, from.kind).memento) return { placed, left: from };
    let left: Item | undefined = from;
    const poured = placed.map((one) => {
        if (!left) return one;
        const result = pour(content, left, one.item);
        left = result.left;
        return result.onto === one.item ? one : { ...one, item: result.onto };
    });
    return { placed: poured, ...(left && { left }) };
}

/** What lies there with one item less on a stack, which is gone after the last. */
export const takeFromStack = (placed: readonly BagItem[], id: number): readonly BagItem[] =>
    placed.flatMap((one) => {
        if (one.item.id !== id) return [one];
        const left = getCount(one.item) - 1;
        return left > 0 ? [{ ...one, item: withCount(one.item, left) }] : [];
    });
