import { beforeEach, describe, expect, it } from 'vitest';
import type { Drawing, Thing } from './drawing.ts';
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

describe('what doors are for', () => {
    const door: Thing = { kind: 'door', mark: 'any', column: 0, row: 0, columns: 2, rows: 1 };
    const listMarks = () =>
        editor.drawing.things.map((thing) => (thing.kind === 'door' ? thing.mark : thing.kind));
    const click = (column: number, row: number) => {
        editor.press(at(column, row), false);
        editor.release();
    };
    beforeEach(() => {
        drag([4, 4], [13, 10]);
        commits = [];
    });

    it('is what was chosen last, for every door that is placed', () => {
        editor.setDoorMark('side');
        expect(commits).toEqual([]);
        editor.choose(door);
        click(5, 3);
        editor.setDoorMark('main');
        // It is still the same tile.
        expect(editor.isChosen(door)).toBe(true);
        click(9, 3);
        editor.drop();
        editor.take(door);
        editor.move(at(9, 11));
        editor.release();
        expect(listMarks()).toEqual(['side', 'main', 'main']);
    });

    it('changes for the picked door alone, as a step of its own', () => {
        editor.choose(door);
        click(5, 3);
        click(9, 3);
        editor.drop();
        click(5, 3);
        expect(editor.doorMark).toBe('any');
        editor.setDoorMark('main');
        expect(listMarks()).toEqual(['main', 'any']);
        expect(commits).toHaveLength(3);
        editor.setDoorMark('main');
        expect(commits).toHaveLength(3);
        // What is picked says what it is for, and without that, what the next one will be.
        click(9, 3);
        expect(editor.doorMark).toBe('any');
        editor.drop();
        expect(editor.doorMark).toBe('main');
    });

    it('comes with where the door can go, only while one is on its way', () => {
        const top = () => editor.doorPlaces.filter(({ row }) => row === 3);
        expect(editor.doorPlaces).toEqual([]);
        editor.choose(door);
        expect(top().map(({ column }) => column)).toEqual([4, 8, 12]);
        click(8, 3);
        expect(top().map(({ column }) => column)).toEqual([4, 12]);
        editor.drop();
        expect(editor.doorPlaces).toEqual([]);
        // It can also stay where it is.
        editor.press(at(8, 3), false);
        expect(top().map(({ column }) => column)).toEqual([4, 8, 12]);
        editor.release();
        editor.choose({ kind: 'group', column: 0, row: 0, columns: 1, rows: 1 });
        expect(editor.doorPlaces).toEqual([]);
    });
});

describe('a chosen tile', () => {
    const group = { kind: 'group', column: 0, row: 0, columns: 1, rows: 1 } as const;
    const crates: Thing = {
        ...{ kind: 'piece', piece: { prop: 'crates', fills: 'cell' } },
        ...{ column: 0, row: 0, columns: 2, rows: 1 },
    };
    const click = (column: number, row: number, erases = false) => {
        editor.press(at(column, row), erases);
        editor.release();
    };
    const listSpots = () => editor.drawing.things.map(({ column, row }) => [column, row]);
    beforeEach(() => {
        drag([4, 4], [12, 10]);
        commits = [];
    });

    it('is placed with every click, one step each', () => {
        editor.choose(group);
        click(6, 6);
        click(7, 6);
        click(9, 9);
        expect(listSpots()).toEqual([
            [6, 6],
            [7, 6],
            [9, 9],
        ]);
        expect(commits).toHaveLength(3);
        expect(editor.chosen).toEqual(group);
    });

    it('leaves what is there to be moved and removed', () => {
        editor.choose(group);
        click(6, 6);
        drag([6, 6], [8, 8]);
        expect(listSpots()).toEqual([[8, 8]]);
        click(8, 8, true);
        click(9, 9, true);
        expect(listSpots()).toEqual([]);
        click(5, 5);
        expect(listSpots()).toEqual([[5, 5]]);
    });

    it('shows where it would land, and where it fits nowhere', () => {
        editor.choose(group);
        editor.move(at(6, 6));
        expect(editor.outline).toMatchObject({ thing: { column: 6, row: 6 }, fits: true });
        editor.move(at(2, 6));
        expect(editor.outline).toMatchObject({ thing: { column: 4, row: 6 }, fits: true });
        click(6, 6);
        // It would be picked up.
        editor.move(at(6, 6));
        expect(editor.outline).toBeUndefined();
        editor.show(emptyDrawing);
        expect(editor.outline).toMatchObject({ thing: { column: 6, row: 6 }, fits: false });
        editor.leave();
        expect(editor.outline).toBeUndefined();
    });

    it('is as large as it is pulled, if it can be', () => {
        editor.choose(crates);
        drag([5, 5], [8, 6]);
        expect(editor.drawing.things).toMatchObject([{ column: 5, row: 5, columns: 4, rows: 2 }]);
        // Next to the corner of the last one.
        click(10, 7);
        expect(editor.drawing.things).toHaveLength(2);
        expect(editor.drawing.things[1]).toMatchObject({ columns: 2, rows: 1 });
        expect(commits).toHaveLength(2);
    });

    it('moves what there is only one of', () => {
        editor.choose({ ...group, kind: 'arrival' });
        click(6, 6);
        click(9, 7);
        expect(listSpots()).toEqual([[9, 7]]);
    });

    it('ends with Escape, with a second click on it, and with another tool', () => {
        const ends = [
            () => editor.drop(),
            () => editor.choose({ ...group }),
            () => editor.setTool('draw'),
            () => editor.setTool('place'),
        ];
        for (const end of ends) {
            editor.choose(group);
            expect(editor.tool).toBe('place');
            end();
            expect(editor.chosen).toBeUndefined();
        }
        click(6, 6);
        expect(listSpots()).toEqual([]);
        editor.choose(group);
        editor.choose(crates);
        expect(editor.chosen).toEqual(crates);
    });
});
