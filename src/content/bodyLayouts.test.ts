import { expect, it } from 'vitest';
import { fitsSlot, getCells, getSize, getTurnsInSlot } from '../sim/items.ts';
import type { SlotDef } from '../sim/items.ts';
import { content } from './gameContent.ts';

const isOverlapping = (a: SlotDef, b: SlotDef) =>
    a.at.x < b.at.x + b.size.width &&
    b.at.x < a.at.x + a.size.width &&
    a.at.y < b.at.y + b.size.height &&
    b.at.y < a.at.y + a.size.height;

const bodies = Object.entries(content.actors).flatMap(([kind, { body }]) =>
    body ? [{ kind, body }] : [],
);

it('lays out the slots of every body inside its picture, apart from each other', () => {
    for (const { kind, body } of bodies)
        for (const [index, slot] of body.slots.entries()) {
            const where = `${kind} ${slot.name}`;
            expect(slot.at.x, where).toBeGreaterThanOrEqual(0);
            expect(slot.at.y, where).toBeGreaterThanOrEqual(0);
            expect(slot.at.x + slot.size.width, where).toBeLessThanOrEqual(body.size.width);
            expect(slot.at.y + slot.size.height, where).toBeLessThanOrEqual(body.size.height);
            for (const other of body.slots.slice(index + 1))
                expect(isOverlapping(slot, other), `${where} and ${other.name}`).toBe(false);
        }
});

/** How far something huge may stick out over each edge of a slot, in bag cells. */
const STICKS_OUT = 0.5;

it('makes every slot about as large as everything it takes, so that it shows at its bag size', () => {
    for (const { kind, body } of bodies)
        for (const slot of body.slots)
            for (const [item, def] of Object.entries(content.items ?? {})) {
                if (!fitsSlot(def, slot)) continue;
                const { width, height } = getSize(getCells(def.shape));
                const [wide, tall] =
                    getTurnsInSlot(def, slot) === 0 ? [width, height] : [height, width];
                const where = `${item}, ${width}×${height}, in ${kind} ${slot.name}`;
                const most = item === 'theFence' ? 2 * STICKS_OUT : 0;
                expect(wide - slot.size.width, where).toBeLessThanOrEqual(most);
                expect(tall - slot.size.height, where).toBeLessThanOrEqual(most);
            }
});
