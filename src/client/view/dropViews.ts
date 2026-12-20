import { TICK_RATE } from '../../sim/config.ts';
import type { ItemDrop } from '../../sim/loot.ts';
import type { DropView } from '../render/renderer.ts';

/** White, for items without anything special about them. Every item is that for now. */
const PLAIN_ITEM = 0xf2f0ea;

/**
 * Items on the ground, and how long ago each dropped. The server's tick only moves in steps, so the
 * age goes on smoothly from when each was first seen.
 */
export function createDropViews() {
    /** By drop id: its age when first seen, and the view time then, in seconds. */
    let seen = new Map<number, { age: number; at: number }>();
    return (drops: readonly ItemDrop[], tick: number, time: number): DropView[] => {
        const next = new Map<number, { age: number; at: number }>();
        const views = drops.map(({ id, position, from, droppedAt }) => {
            const first = seen.get(id) ?? {
                age: Math.max(0, (tick - droppedAt) / TICK_RATE),
                at: time,
            };
            next.set(id, first);
            return { id, position, from, age: first.age + time - first.at, color: PLAIN_ITEM };
        });
        seen = next;
        return views;
    };
}
