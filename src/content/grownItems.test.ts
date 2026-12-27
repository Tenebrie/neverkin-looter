import { expect, it } from 'vitest';
import { isUnique } from '../sim/affixes.ts';
import { isCollected } from '../sim/collection.ts';
import { listAllBodies } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { fitsSlot, getItemDef } from '../sim/items.ts';
import { content } from './gameContent.ts';

const slots = listAllBodies(content).flatMap((body) => body.slots);

it('grows items that fit only where they grow, one slot each, and nothing else fits there', () => {
    expect(slots.some(({ grows }) => grows !== undefined)).toBe(true);
    for (const slot of slots) {
        const { grows } = slot;
        if (grows === undefined) continue;
        const def = getItemDef(content, grows);
        expect(fitsSlot(def, slot), grows).toBe(true);
        expect(def.fills ?? 1, grows).toBe(1);
        for (const other of slots) if (fitsSlot(def, other)) expect(other.grows).toBe(grows);
        for (const [kind, one] of Object.entries<ItemDef>(content.items))
            if (kind !== grows) expect(fitsSlot(one, slot), kind).toBe(false);
    }
});

it('never drops what grows, nor misses it in the collection', () => {
    for (const { grows } of slots) {
        if (grows === undefined) continue;
        expect(getItemDef(content, grows).drop).toBeUndefined();
        expect(isCollected(content, grows)).toBe(false);
        expect(isUnique(getItemDef(content, grows))).toBe(true);
    }
});
