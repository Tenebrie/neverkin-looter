import { beforeEach, describe, expect, it } from 'vitest';
import type { Drawing } from './drawing.ts';
import { emptyDrawing, isFloor, listFloor } from './drawing.ts';
import type { PlanEditor } from './planEditor.ts';
import { createPlanEditor } from './planEditor.ts';

let editor: PlanEditor;
let commits: Drawing[];
beforeEach(() => {
    commits = [];
    editor = createPlanEditor(emptyDrawing, {
        onChange() {},
        onCommit: (drawing) => commits.push(drawing),
    });
});

/** In the middle of a cell, or next to it. */
const at = (column: number, row: number) => ({ x: column + 0.5, y: row + 0.5 });
const drag = (from: readonly [number, number], to: readonly [number, number], erases = false) => {
    editor.press(at(...from), erases);
    editor.move(at(...to));
    editor.release();
};

describe('drawing with the pointer', () => {
    it('draws with the left button and erases with the right, one step each', () => {
        drag([4, 4], [9, 8]);
        drag([6, 5], [7, 6], true);
        expect(commits).toHaveLength(2);
        expect(listFloor(editor.drawing)).toHaveLength(30 - 4);
        expect(isFloor(editor.drawing, 6, 5)).toBe(false);
    });

    it('is no step if nothing changes', () => {
        drag([4, 4], [9, 8]);
        drag([5, 5], [6, 6]);
        expect(commits).toHaveLength(1);
    });

    it('paints with the brush exactly what it outlines', () => {
        editor.setTool('draw', 'brush');
        const spots = [
            { x: 4.02, y: 4.98 },
            { x: 4.98, y: 4.02 },
            { x: 5.01, y: 4.99 },
            { x: 11.3, y: 7.7 },
        ];
        const outlined: string[] = [];
        const note = () => {
            const { outline } = editor;
            if (outline?.type === 'cell')
                outlined.push(`${outline.cell.column},${outline.cell.row}`);
        };
        for (const [index, spot] of spots.entries()) {
            if (index === 0) editor.press(spot, false);
            else editor.move(spot);
            note();
        }
        editor.release();
        const painted = listFloor(editor.drawing).map(({ column, row }) => `${column},${row}`);
        // Seven columns further on: one cell for each, and none beside them.
        expect(painted).toHaveLength(8);
        for (const cell of outlined) expect(painted).toContain(cell);
    });

    it('paints one cell while the pointer trembles on it', () => {
        editor.setTool('draw', 'brush');
        editor.press({ x: 8.5, y: 8.5 }, false);
        for (const x of [8.01, 8.99, 8.3]) editor.move({ x, y: 8.99 });
        editor.release();
        expect(listFloor(editor.drawing)).toEqual([{ column: 8, row: 8 }]);
    });
});

describe('placing with the pointer', () => {
    beforeEach(() => drag([4, 4], [12, 10]));

    it('drops what comes from the palette, and nothing off the plan', () => {
        const group = { kind: 'group', column: 0, row: 0, columns: 1, rows: 1 } as const;
        editor.take(group);
        expect(editor.tool).toBe('place');
        editor.move(at(7, 7));
        editor.release();
        expect(editor.drawing.things).toMatchObject([{ column: 7, row: 7 }]);
        editor.take(group);
        editor.move(at(7, 9));
        editor.move(at(-3, 7));
        editor.release();
        expect(editor.drawing.things).toHaveLength(1);
        // It moves by where it was taken, and the right button takes it away.
        drag([7, 7], [9, 8]);
        expect(editor.drawing.things).toMatchObject([{ column: 9, row: 8 }]);
        editor.press(at(9, 8), true);
        editor.release();
        expect(editor.drawing.things).toEqual([]);
        expect(commits).toHaveLength(4);
    });

    it('pulls a row of crates longer by its corner', () => {
        const piece = { prop: 'crates', fills: 'cell' } as const;
        editor.take({ kind: 'piece', piece, column: 0, row: 0, columns: 2, rows: 1 });
        editor.move({ x: 7, y: 6.5 });
        editor.release();
        expect(editor.drawing.things).toMatchObject([{ column: 6, row: 6, columns: 2 }]);
        editor.press({ x: 8.1, y: 7.1 }, false);
        editor.move({ x: 11.2, y: 8.1 });
        editor.release();
        expect(editor.drawing.things).toMatchObject([{ column: 6, row: 6, columns: 5, rows: 2 }]);
        editor.removePicked();
        expect(editor.drawing.things).toEqual([]);
    });
});
