import { DRAWING_SPACE } from '../net/roomChanges.ts';
import type { Drawing } from './drawing.ts';
import { isFloor, listCells } from './drawing.ts';
import type { Point } from './planEditor.ts';

// What of the drawing area can be seen. It says where every cell is on the page, and so which one the pointer is on.

/** Where the drawing area is on the canvas, in pixels of the page. */
export interface PlanSpot {
    left: number;
    top: number;
    /** How large a cell is. */
    cell: number;
}

const [SIDE_ROOM, TOP_ROOM] = [24, 28];

/**
 * Where the drawing area lies on a canvas of this size, with `center` in the middle. As large as all of it fits, and in
 * whole pixels, so that all cells are alike.
 */
export function placePlan(
    { width, height }: { width: number; height: number },
    center: Point,
): PlanSpot {
    const cell = Math.max(
        4,
        Math.floor(Math.min(width - SIDE_ROOM, height - TOP_ROOM) / DRAWING_SPACE),
    );
    return {
        cell,
        left: Math.floor(width / 2 - center.x * cell),
        top: Math.floor(height / 2 - center.y * cell),
    };
}

/** What is under a place on the canvas. */
export const toPlanPoint = ({ left, top, cell }: PlanSpot, { x, y }: Point): Point => ({
    x: (x - left) / cell,
    y: (y - top) / cell,
});

/** The middle after the picture was moved by so many pixels. Any cell can get there, and nothing beyond them. */
export function moveCenter(center: Point, by: Point, cell: number): Point {
    const keepIn = (at: number) => Math.min(DRAWING_SPACE - 0.5, Math.max(0.5, at));
    return { x: keepIn(center.x - by.x / cell), y: keepIn(center.y - by.y / cell) };
}

/** The middle of what is drawn, or of the drawing area while there is nothing. */
export function findCenter(drawing: Drawing): Point {
    const floor = drawing.floor.flatMap((line, row) =>
        [...line.keys()]
            .filter((column) => isFloor(drawing, column, row))
            .map((column) => ({ column, row })),
    );
    const cells = [...floor, ...drawing.things.flatMap(listCells)];
    if (cells.length === 0) return { x: DRAWING_SPACE / 2, y: DRAWING_SPACE / 2 };
    const findMiddle = (all: readonly number[]) => (Math.min(...all) + Math.max(...all) + 1) / 2;
    return {
        x: findMiddle(cells.map(({ column }) => column)),
        y: findMiddle(cells.map(({ row }) => row)),
    };
}
