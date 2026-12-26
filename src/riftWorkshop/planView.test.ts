import { expect, it } from 'vitest';
import { DRAWING_SPACE } from '../net/roomChanges.ts';
import { emptyDrawing, paint } from './drawing.ts';
import { findCenter, moveCenter, placePlan, toPlanPoint } from './planView.ts';

const canvas = { width: 665, height: 660 };
const middle = { x: DRAWING_SPACE / 2, y: DRAWING_SPACE / 2 };
const getCell = (at: { x: number; y: number }) => ({ x: Math.floor(at.x), y: Math.floor(at.y) });

it('finds the exact cell under every edge of it, wherever the view was moved', () => {
    const { cell } = placePlan(canvas, middle);
    let center = middle;
    for (const by of [
        { x: 0, y: 0 },
        { x: 37, y: -12 },
        { x: -101, y: 55 },
        { x: 0.4, y: 0.4 },
    ]) {
        center = moveCenter(center, by, cell);
        const spot = placePlan(canvas, center);
        expect(spot.cell).toBe(cell);
        const [left, top] = [spot.left + 7 * cell, spot.top + 11 * cell];
        for (const inside of [0, cell - 1])
            expect(getCell(toPlanPoint(spot, { x: left + inside, y: top + inside }))).toEqual({
                x: 7,
                y: 11,
            });
        expect(getCell(toPlanPoint(spot, { x: left - 1, y: top - 1 }))).toEqual({ x: 6, y: 10 });
    }
});

it('moves by as many pixels as it is told', () => {
    const before = placePlan(canvas, middle);
    const after = placePlan(canvas, moveCenter(middle, { x: 30, y: -17 }, before.cell));
    expect([after.left - before.left, after.top - before.top]).toEqual([30, -17]);
});

it('goes as far as the cells in the corners, and no further', () => {
    const far = moveCenter(middle, { x: 9999, y: -9999 }, 24);
    expect(far).toEqual({ x: 0.5, y: DRAWING_SPACE - 0.5 });
});

it('has the middle of a room, or of the drawing area without one', () => {
    expect(findCenter(emptyDrawing)).toEqual(middle);
    const cells = [
        { column: 3, row: 4 },
        { column: 8, row: 4 },
    ];
    expect(findCenter(paint(emptyDrawing, cells, true))).toEqual({ x: 6, y: 4.5 });
});
