import { describe, expect, it } from 'vitest';
import { DRAWING_SPACE } from '../net/roomChanges.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import { parseRoom } from '../sim/roomPlan.ts';
import type { Drawing, Thing } from './drawing.ts';
import {
    addThing,
    canAdd,
    emptyDrawing,
    listDoorPlaces,
    listFloor,
    markDoor,
    moveThing,
    paint,
    resizeThing,
    settle,
} from './drawing.ts';
import { fromPlan, mirrorDrawing, toPlan, turnDrawing } from './drawingPlan.ts';
import { listBrushCells, listShapeCells, spanArea } from './strokes.ts';

const boat = { prop: 'boat', fills: 'block' } as const;
const crates = { prop: 'crates', fills: 'cell', turn: 'mixed' } as const;
const hall: RoomPlan = {
    turns: 'any',
    plan: [
        '####++####',
        '#c......##',
        '#..1.....#',
        '+....BB..#',
        '+.o..BB..#',
        '#..2...3.#',
        '#.CCC....#',
        '#####++###',
    ],
    pieces: { B: boat, C: crates },
};
const at = { column: 5, row: 5 };
const cell = { columns: 1, rows: 1 };
const draw = (plan: readonly string[]) => fromPlan({ turns: 'any', plan }, at);
const write = (drawing: Drawing) => toPlan(drawing, 'any').plan.plan;
const door: Thing = { kind: 'door', mark: 'any', column: 0, row: 0, columns: 2, rows: 1 };
const group: Thing = { kind: 'group', column: 0, row: 0, ...cell };

describe('a room in the workshop', () => {
    it('is the same again when it is saved', () => {
        expect(toPlan(fromPlan(hall, at), 'any')).toEqual({ plan: hall, at });
    });

    it('lies in the middle, unless it was drawn elsewhere', () => {
        expect(toPlan(fromPlan(hall), 'any').at).toEqual({ column: 8, row: 9 });
    });

    it('grows and shrinks with what is painted', () => {
        const room = paint(emptyDrawing, listShapeCells('rectangle', spanArea(at, at)), true);
        const wide = paint(
            room,
            listShapeCells('rectangle', spanArea(at, { column: 8, row: 6 })),
            true,
        );
        expect(write(wide)).toEqual(['######', '#....#', '#....#', '######']);
        const hole = paint(wide, [{ column: 6, row: 5 }], false);
        expect(write(hole)).toEqual(['######', '#.#..#', '#....#', '######']);
        expect(toPlan(paint(hole, listFloor(hole), false), 'any').plan.plan).toEqual([]);
    });

    it('always has room for a wall around it', () => {
        const all = listShapeCells(
            'rectangle',
            spanArea({ column: -9, row: -9 }, { column: 99, row: 99 }),
        );
        const full = paint(emptyDrawing, [...all, { column: 0, row: 0 }], true);
        expect(listFloor(full)).toHaveLength((DRAWING_SPACE - 2) ** 2);
        expect(write(full)).toHaveLength(DRAWING_SPACE);
    });

    it('loses what has no floor any more', () => {
        const drawing = fromPlan(hall, at);
        const gone = settle(
            paint(
                drawing,
                [
                    { column: 8, row: 7 },
                    { column: 10, row: 8 },
                ],
                false,
            ),
        );
        const kinds = gone.things.map(({ kind }) => kind);
        expect(kinds.filter((kind) => kind === 'group')).toHaveLength(2);
        // A boat with a hole in its floor is no boat.
        expect(kinds.filter((kind) => kind === 'piece')).toHaveLength(1);
        // Groups count on from 1.
        expect(
            parseRoom({ ...hall, plan: write(gone) }).problems.map(({ text }) => text),
        ).not.toContain('There is no group 1');
    });
});

describe('ways to draw', () => {
    it('fill a rectangle whichever way it is dragged', () => {
        const [a, b] = [
            { column: 3, row: 9 },
            { column: 7, row: 4 },
        ];
        expect(spanArea(a, b)).toEqual({ column: 3, row: 4, columns: 5, rows: 6 });
        expect(spanArea(b, a)).toEqual(spanArea(a, b));
    });

    it('leave out the corners of something round', () => {
        const cells = listShapeCells('round', { column: 1, row: 1, columns: 6, rows: 6 });
        const drawing = paint(emptyDrawing, cells, true);
        const plan = write(drawing);
        expect(plan[1]).toBe('##....##');
        expect(plan[3]).toBe('#......#');
        expect(plan).toEqual([...plan].reverse());
    });

    it('make a line of single cells with the brush, however fast it is', () => {
        for (let x = -12; x <= 12; x++)
            for (let y = -12; y <= 12; y++) {
                const from = { column: 12, row: 12 };
                const to = { column: 12 + x, row: 12 + y };
                const cells = [from, ...listBrushCells(from, to)];
                // As few as there can be, each next to the last one.
                expect(cells).toHaveLength(Math.max(Math.abs(x), Math.abs(y)) + 1);
                expect(cells.at(-1)).toEqual(to);
                for (const [index, one] of cells.slice(1).entries()) {
                    const last = cells[index] ?? from;
                    const far = [one.column - last.column, one.row - last.row].map(Math.abs);
                    expect(Math.max(...far)).toBe(1);
                }
            }
    });
});

describe('doors', () => {
    const yard = draw(['########', '#......#', '#......#', '#......#', '#......#', '########']);
    const put = (drawing: Drawing, column: number, row: number) =>
        addThing(drawing, { ...door, column, row }) ?? drawing;

    it('jump to the closest wall with floor behind it', () => {
        expect(write(put(yard, 8, 2))[0]).toBe('###++###');
        expect(write(put(yard, 8, 20)).at(-1)).toBe('###++###');
        const left = write(put(yard, 2, 8));
        // On the grid of the drawing area.
        expect(left.map((line) => line[0]).join('')).toBe('###++#');
        // Never in a corner, where no floor is behind it.
        expect(write(put(yard, 5, 3))[0]).toBe('###++###');
    });

    it('are never next to each other, or behind something solid', () => {
        const two = put(put(yard, 8, 2), 8, 2);
        expect(parseRoom({ turns: 'any', plan: write(two) }).problems).toEqual([]);
        const blocked = draw(['########', '#.oooo.#', '#......#', '########']);
        expect(write(put(blocked, 8, 5))[0]).toBe('########');
    });

    it('are in step with the others in their wall, wherever those are', () => {
        const long = draw([
            '#++#############',
            '#..............#',
            '#..............#',
            '################',
        ]);
        const top = () =>
            listDoorPlaces(long).filter(({ row, columns }) => row === 5 && columns === 2);
        // From the door that is there already, which isn't on the grid.
        expect(top().map(({ column }) => column)).toEqual([10, 14, 18]);
        expect(write(put(long, 12, 4))[0]).toBe('#++##++#########');
        expect(write(put(long, 13, 4))[0]).toBe('#++######++#####');
        const three = put(put(long, 12, 4), 16, 4);
        expect(parseRoom({ turns: 'any', plan: write(three) }).problems).toEqual([]);
        // The wall across has its own grid.
        const bottom = listDoorPlaces(long).filter(({ row }) => row === 8);
        expect(bottom.map(({ column }) => column)).toEqual([8, 12, 16]);
    });

    it('go off the grid where nothing else fits, and stay where they are drawn', () => {
        const small = draw(['####', '#..#', '#..#', '####']);
        expect(write(put(small, 6, 2))[0]).toBe('#++#');
        const drawn = draw(['#++#####', '#......#', '########']);
        expect(settle(drawn)).toEqual(drawn);
        expect(moveThing(drawn, 0, { column: 7, row: 5 }).things).toMatchObject([{ column: 8 }]);
    });

    it('keep what they are for when they are saved, moved, turned and mirrored', () => {
        const plan = ['#==##--#', '+......#', '+......#', '########'];
        const drawing = draw(plan);
        expect(drawing.things).toMatchObject([{ mark: 'main' }, { mark: 'side' }, { mark: 'any' }]);
        expect(write(drawing)).toEqual(plan);
        expect(write(markDoor(drawing, 2, 'side'))[1]).toBe('-......#');
        expect(write(mirrorDrawing(drawing))[0]).toBe('#--##==#');
        const turned = write(turnDrawing(drawing));
        expect(turned.map((line) => line.at(-1)).join('')).toBe('#==##--#');
        expect(moveThing(drawing, 0, { column: 8, row: 8 }).things[0]).toMatchObject({
            ...{ mark: 'main', row: 8 },
        });
    });

    it('jump again when the wall moves', () => {
        const room = put(yard, 8, 2);
        const higher = settle(
            paint(
                room,
                listShapeCells('rectangle', { column: 6, row: 3, columns: 6, rows: 3 }),
                true,
            ),
        );
        expect(write(higher)[0]).toBe('###++###');
        expect(write(higher)).toHaveLength(9);
    });

    it('can’t be where there is no room', () => {
        expect(addThing(emptyDrawing, door)).toBeUndefined();
    });
});

describe('things', () => {
    const yard = draw(['########', '#......#', '#......#', '#......#', '########']);

    it('go to the closest free floor', () => {
        const one = addThing(yard, { ...group, column: 0, row: 6 });
        const two = one && addThing(one, { ...group, column: 0, row: 6 });
        expect(two && write(two)[1]).toMatch(/^#1/);
        expect(two?.things).toHaveLength(2);
    });

    it('stay where they are put, such as clutter in a cubby or in the middle', () => {
        const cubby = draw(['#####', '#...#', '##.##', '#####']);
        const cluttered = addThing(cubby, { kind: 'clutter', column: 7, row: 7, ...cell });
        expect(cluttered && write(cluttered)).toEqual(['#####', '#...#', '##c##', '#####']);
        const middle = addThing(yard, { kind: 'clutter', column: 8, row: 7, ...cell });
        expect(middle?.things).toMatchObject([{ column: 8, row: 7 }]);
    });

    it('are at most nine groups, and one of what a room is for', () => {
        let drawing = yard;
        for (let count = 0; count < 12; count++) drawing = addThing(drawing, group) ?? drawing;
        expect(drawing.things).toHaveLength(9);
        expect(canAdd(drawing, 'group')).toBe(false);
        const chest = addThing(yard, { ...group, kind: 'chest' }) ?? yard;
        const boss = addThing(chest, { ...group, kind: 'boss' });
        expect(boss?.things.map(({ kind }) => kind)).toEqual(['boss']);
    });

    it('move to where they fit, and only grow where it is free', () => {
        const drawing = fromPlan(hall, at);
        const index = drawing.things.findIndex(
            (thing) => thing.kind === 'piece' && thing.piece.prop === 'crates',
        );
        const moved = moveThing(drawing, index, { column: 10, row: 7 });
        expect(moved.things[index]).toMatchObject({ column: 10, row: 7, columns: 3 });
        // Not in front of the door, which nobody could go through any more.
        const shut = moveThing(drawing, index, { column: 9, row: 11 });
        expect(shut.things[index]).not.toMatchObject({ column: 9, row: 11 });
        const grown = resizeThing(drawing, index, { column: 6, row: 11, columns: 4, rows: 1 });
        expect(grown.things[index]).toMatchObject({ column: 6, columns: 4 });
        const over = { column: 7, row: 9, columns: 4, rows: 3 };
        expect(resizeThing(drawing, index, over)).toBe(drawing);
    });

    it('stay two when two boats lie side by side', () => {
        const near: Thing = { kind: 'piece', piece: boat, column: 7, row: 6, columns: 2, rows: 2 };
        const one = addThing(yard, near);
        const two = one && addThing(one, { ...near, column: 9 });
        const saved = two && toPlan(two, 'any').plan;
        expect(Object.values(saved?.pieces ?? {})).toEqual([boat, boat]);
        expect(saved && fromPlan(saved, at).things).toHaveLength(2);
    });
});

describe('a turned drawing', () => {
    const fixedTurn: RoomPlan = {
        ...hall,
        pieces: { B: { ...boat, turn: Math.PI / 2 }, C: crates },
    };

    it('is as it was after four turns, or two mirrors', () => {
        const start = fromPlan(fixedTurn, at);
        let drawing = start;
        for (let turn = 0; turn < 4; turn++) drawing = turnDrawing(drawing);
        expect(toPlan(drawing, 'any')).toEqual(toPlan(start, 'any'));
        expect(toPlan(mirrorDrawing(mirrorDrawing(start)), 'any').plan.plan).toEqual(hall.plan);
    });

    it('goes clockwise', () => {
        const drawing = draw(['#++##', '#...#', '#...#', '#..1#', '#####']);
        expect(write(turnDrawing(drawing))).toEqual(['#####', '#...+', '#...+', '#1..#', '#####']);
        expect(write(mirrorDrawing(drawing))).toEqual([
            '##++#',
            '#...#',
            '#...#',
            '#1..#',
            '#####',
        ]);
    });
});
