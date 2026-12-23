import { expect, it } from 'vitest';
import { BAG } from '../sim/inventory.ts';
import { getSpotUnder, isGridUnder } from './itemGrid.ts';

it('shows where what is held goes in the bag only while a click would put it there', () => {
    const bag = { left: 100, top: 300, right: 400, bottom: 500 };
    const panel = { left: 80, top: 0, right: 420, bottom: 560 };
    const cell = 25;
    // Over the bag, and a little past its edge on the panel.
    expect(isGridUnder({ x: 101, y: 499 }, bag, panel, cell, false)).toBe(true);
    expect(isGridUnder({ x: 90, y: 400 }, bag, panel, cell, false)).toBe(true);
    expect(isGridUnder({ x: 250, y: 540 }, bag, panel, cell, false)).toBe(true);
    // Not over a slot, which takes it instead.
    expect(isGridUnder({ x: 250, y: 280 }, bag, panel, cell, true)).toBe(false);
    // Off the panel, where it would be dropped, even next to the bag.
    expect(isGridUnder({ x: 70, y: 400 }, bag, panel, cell, false)).toBe(false);
    expect(isGridUnder({ x: 250, y: 570 }, bag, panel, cell, false)).toBe(false);
    // On the panel, but far from the bag.
    expect(isGridUnder({ x: 250, y: 100 }, bag, panel, cell, false)).toBe(false);
});

it('places what is held by its middle on the cells nearest to where it is drawn', () => {
    // One cell wide: the cell under the pointer, anywhere in it.
    expect(getSpotUnder(BAG, { x: 3.1, y: 2.1 }, { width: 1, height: 3 }, 0)).toEqual({
        x: 3,
        y: 1,
        turns: 0,
    });
    expect(getSpotUnder(BAG, { x: 3.9, y: 2.9 }, { width: 1, height: 3 }, 0)).toMatchObject({
        x: 3,
        y: 1,
    });
    // Two cells wide: the line between its columns nearest the pointer.
    expect(getSpotUnder(BAG, { x: 4.4, y: 2.5 }, { width: 2, height: 3 }, 1)).toEqual({
        x: 3,
        y: 1,
        turns: 1,
    });
    expect(getSpotUnder(BAG, { x: 4.6, y: 2.6 }, { width: 2, height: 3 }, 1)).toMatchObject({
        x: 4,
        y: 1,
    });
});

it('keeps what is held a little past an edge of the bag inside it', () => {
    expect(getSpotUnder(BAG, { x: -0.4, y: 0.2 }, { width: 2, height: 2 }, 0)).toMatchObject({
        x: 0,
        y: 0,
    });
    expect(
        getSpotUnder(BAG, { x: BAG.width - 0.1, y: 99 }, { width: 2, height: 1 }, 0),
    ).toMatchObject({
        x: BAG.width - 2,
        y: BAG.height - 1,
    });
});
