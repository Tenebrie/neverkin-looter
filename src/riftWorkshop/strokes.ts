import { DRAWING_SPACE } from '../net/roomChanges.ts';
import type { Cell } from '../sim/roomPlan.ts';
import type { Area } from './drawing.ts';
import { listCells } from './drawing.ts';

// What each way to draw covers.

export type Shape = 'rectangle' | 'round' | 'brush';

const clamp = (value: number) => Math.max(1, Math.min(DRAWING_SPACE - 2, value));

/** The rectangle between two cells, both included, as far as there can be floor. */
export function spanArea(from: Cell, to: Cell): Area {
    const [left, right] = [from.column, to.column].sort((a, b) => a - b).map(clamp);
    const [top, bottom] = [from.row, to.row].sort((a, b) => a - b).map(clamp);
    return {
        ...{ column: left ?? 1, row: top ?? 1 },
        columns: (right ?? 1) - (left ?? 1) + 1,
        rows: (bottom ?? 1) - (top ?? 1) + 1,
    };
}

/** The cells of a rectangle, or those whose middle is in the ellipse that fills it. */
export function listShapeCells(shape: Exclude<Shape, 'brush'>, area: Area): Cell[] {
    const cells = listCells(area);
    if (shape === 'rectangle') return cells;
    const [halfWidth, halfHeight] = [area.columns / 2, area.rows / 2];
    return cells.filter(({ column, row }) => {
        const x = (column + 0.5 - area.column - halfWidth) / halfWidth;
        const y = (row + 0.5 - area.row - halfHeight) / halfHeight;
        return x * x + y * y <= 1;
    });
}

/**
 * The cells of a brush from the one it was on to the one it is on now, without the first: one after another, with no more
 * than it takes, however far it went at once. It never adds one beside that.
 */
export function listBrushCells(from: Cell, to: Cell): Cell[] {
    const [x, y] = [to.column - from.column, to.row - from.row];
    const steps = Math.max(Math.abs(x), Math.abs(y));
    return Array.from({ length: steps }, (_, step) => ({
        column: Math.round(from.column + (x * (step + 1)) / steps),
        row: Math.round(from.row + (y * (step + 1)) / steps),
    }));
}
