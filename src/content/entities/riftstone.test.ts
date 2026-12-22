import { expect, it, vi } from 'vitest';
import type { EntityContext } from '../../sim/api.ts';
import type { Rift } from '../../sim/rift.ts';
import { riftstone } from './riftstone.ts';

const open: Rift = {
    dungeon: { origin: { x: 0, y: 0 }, cell: 2, rows: ['#'], entrance: { x: 0, y: 0 } },
    props: [],
    openedAt: 0,
};

/** Uses the stone, and says which of its doings it asked for. */
function use(rift: Rift | null, choice?: number) {
    const [openRift, closeRift, keepRift] = [vi.fn(), vi.fn(), vi.fn()];
    const ctx: Partial<EntityContext> = { rift, choice, openRift, closeRift, keepRift };
    riftstone.interact?.(ctx as EntityContext);
    return { opened: openRift.mock.calls, closed: closeRift.mock.calls.length };
}

it('offers every level that is open, and none while there is a rift', () => {
    const levels = (rift: Rift | null, highest: number) =>
        riftstone.choices?.(rift, highest).map(({ value }) => value);
    expect(levels(null, 1)).toEqual([1]);
    expect(levels(null, 3)).toEqual([1, 2, 3]);
    expect(levels(open, 3)).toEqual([]);
});

it('opens a rift at the chosen level, or at the usual one', () => {
    expect(use(null, 2).opened).toEqual([[2]]);
    expect(use(null).opened).toEqual([[]]);
});

it('never closes a rift that a friend opened while someone was choosing', () => {
    expect(use(open, 2).closed).toBe(0);
    expect(use(open).closed).toBe(1);
});
