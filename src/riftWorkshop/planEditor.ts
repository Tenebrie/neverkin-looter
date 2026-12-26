import { DRAWING_SPACE } from '../net/roomChanges.ts';
import type { Cell, DoorMark } from '../sim/roomPlan.ts';
import type { Area, Drawing, Thing } from './drawing.ts';
import {
    addThing,
    canResize,
    findThing,
    listDoorPlaces,
    markDoor,
    moveThing,
    paint,
    removeThing,
    resizeThing,
    settle,
} from './drawing.ts';
import type { Outline } from './planPicture.ts';
import { listCorners } from './planPicture.ts';
import type { Shape } from './strokes.ts';
import { listBrushCells, listShapeCells, spanArea } from './strokes.ts';

// What the pointer does to a drawing. It knows nothing of the page: places are in cells, with fractions.

export type Tool = 'draw' | 'place';

/** A place on the drawing area, in cells. */
export interface Point {
    x: number;
    y: number;
}

type Drag =
    | { type: 'area'; shape: Exclude<Shape, 'brush'>; from: Cell; area: Area; erases: boolean }
    | { type: 'brush'; last: Cell; cells: Cell[]; erases: boolean }
    /** `held` is where on the thing the pointer is. */
    | { type: 'move'; index: number; held: Point }
    | { type: 'resize'; index: number; anchor: Point }
    /** Something from the palette, which isn't in the room before the pointer is. */
    | { type: 'add'; thing: Thing }
    /** The last thing, which was just placed, and becomes as large as is pulled from there. */
    | { type: 'size'; from: Cell; isPulled: boolean };

/** How close to a corner the pointer has to be to pull it, in cells. */
const CORNER_REACH = 0.6;

const isSame = (a: Drawing, b: Drawing) => JSON.stringify(a) === JSON.stringify(b);

/** Whether both are the same tile. A door is one tile, whatever its mark. */
const isSameTile = (a: Thing, b: Thing) =>
    a.kind === 'door' ? b.kind === 'door' : JSON.stringify(a) === JSON.stringify(b);

const toCell = ({ x, y }: Point): Cell => ({ column: Math.floor(x), row: Math.floor(y) });

export type PlanEditor = ReturnType<typeof createPlanEditor>;

/**
 * Edits one drawing after another. `onChange` hears of everything that looks different, and `onCommit` of each finished
 * change of the drawing, which is a step to take back.
 */
export function createPlanEditor(
    first: Drawing,
    { onChange, onCommit }: { onChange: () => void; onCommit: (drawing: Drawing) => void },
) {
    /** As it was before the drag. */
    let base = first;
    /** As it is shown. */
    let drawing = first;
    let tool: Tool = 'draw';
    let shape: Shape = 'rectangle';
    let picked: number | undefined;
    let pointer: Point | undefined;
    let drag: Drag | undefined;
    /** What every click places, until something else is chosen. */
    let chosen: Thing | undefined;
    /** What was last chosen for doors, which the next one has too. */
    let doorMark: DoorMark = 'any';

    const withMark = (thing: Thing): Thing =>
        thing.kind === 'door' ? { ...thing, mark: doorMark } : thing;
    const getPicked = () => (picked === undefined ? undefined : drawing.things[picked]);
    const commit = () => {
        const isChanged = !isSame(drawing, base);
        base = drawing;
        if (isChanged) onCommit(drawing);
    };
    const isOverPlan = ({ x, y }: Point) => Math.min(x, y) >= 0 && Math.max(x, y) <= DRAWING_SPACE;
    /** Something with its middle at the pointer. */
    const hold = (thing: Thing, { x, y }: Point): Thing => ({
        ...thing,
        column: Math.round(x - thing.columns / 2),
        row: Math.round(y - thing.rows / 2),
    });
    const update = (now: Point) => {
        if (!drag) return;
        const cell = toCell(now);
        if (drag.type === 'area') drag.area = spanArea(drag.from, cell);
        else if (drag.type === 'brush') {
            const added = listBrushCells(drag.last, cell);
            if (added.length === 0) return;
            drag.cells.push(...added);
            drag.last = cell;
            drawing = settle(paint(base, drag.cells, !drag.erases));
        } else if (drag.type === 'move') {
            const { index, held } = drag;
            drawing = moveThing(base, index, {
                column: Math.round(now.x - held.x),
                row: Math.round(now.y - held.y),
            });
        } else if (drag.type === 'resize') {
            const { index, anchor } = drag;
            const [x, y] = [Math.round(now.x), Math.round(now.y)];
            drawing = resizeThing(drawing, index, {
                column: Math.min(anchor.x, x),
                row: Math.min(anchor.y, y),
                columns: Math.max(1, Math.abs(anchor.x - x)),
                rows: Math.max(1, Math.abs(anchor.y - y)),
            });
        } else if (drag.type === 'size') {
            const { from } = drag;
            drag.isPulled ||= from.column !== cell.column || from.row !== cell.row;
            const index = drawing.things.length - 1;
            if (drag.isPulled) drawing = resizeThing(drawing, index, spanArea(from, cell));
        } else {
            const { thing } = drag;
            const next = isOverPlan(now) ? addThing(base, hold(thing, now)) : undefined;
            drawing = next ?? base;
            picked = next && next.things.length - 1;
        }
    };
    const remove = (index: number) => {
        drawing = removeThing(base, index);
        picked = undefined;
        commit();
    };

    return {
        get drawing() {
            return drawing;
        },
        get tool() {
            return tool;
        },
        get shape() {
            return shape;
        },
        get picked() {
            return picked;
        },
        get chosen() {
            return chosen;
        },
        get isDragging() {
            return drag !== undefined;
        },
        isChosen: (thing: Thing): boolean => chosen !== undefined && isSameTile(chosen, thing),
        /** What the picked door is for, or else the next one. */
        get doorMark(): DoorMark {
            const thing = getPicked();
            return thing?.kind === 'door' ? thing.mark : doorMark;
        },
        /** Where the door that is being placed or moved can go. None while there is no such door. */
        get doorPlaces(): readonly Area[] {
            if (drag?.type === 'move')
                return base.things[drag.index]?.kind === 'door'
                    ? listDoorPlaces(base, base.things.toSpliced(drag.index, 1))
                    : [];
            const placed = drag?.type === 'add' ? drag.thing : drag ? undefined : chosen;
            return placed?.kind === 'door' ? listDoorPlaces(base) : [];
        },
        /** What will be drawn, or would be with the next press. */
        get outline(): Outline | undefined {
            if (drag?.type === 'area') {
                const { area, erases } = drag;
                const cells = listShapeCells(drag.shape, area);
                return { type: 'area', area, erases, cells };
            }
            if (drag?.type === 'brush')
                return { type: 'cell', cell: drag.last, erases: drag.erases };
            if (drag || !pointer) return undefined;
            if (chosen) {
                const { column, row } = toCell(pointer);
                // A press would pick that up.
                if (!isOverPlan(pointer) || findThing(drawing, column, row) >= 0) return undefined;
                const held = hold(chosen, pointer);
                const place = addThing(drawing, held)?.things.at(-1);
                return { type: 'thing', thing: place ?? held, fits: place !== undefined };
            }
            if (tool !== 'draw') return undefined;
            return { type: 'cell', cell: toCell(pointer), erases: false };
        },
        /** Shows another drawing, or the same after a step was taken back. */
        show(next: Drawing): void {
            const last = getPicked();
            base = drawing = next;
            drag = undefined;
            // Its place in the list may be another one.
            const index = next.things.findIndex(
                (thing) =>
                    thing.kind === last?.kind &&
                    thing.column === last.column &&
                    thing.row === last.row,
            );
            picked = index < 0 ? undefined : index;
            onChange();
        },
        setTool(next: Tool, nextShape: Shape = shape): void {
            tool = next;
            shape = nextShape;
            chosen = undefined;
            if (tool === 'draw') picked = undefined;
            onChange();
        },
        /** Has every click place one of these from now on, or no longer if it was chosen already. */
        choose(thing: Thing): void {
            chosen = chosen && isSameTile(chosen, thing) ? undefined : withMark(thing);
            tool = 'place';
            picked = undefined;
            onChange();
        },
        /** What the picked door is for, and every door that is placed from now on. */
        setDoorMark(mark: DoorMark): void {
            if (drag) return;
            doorMark = mark;
            if (chosen) chosen = withMark(chosen);
            if (picked !== undefined) drawing = markDoor(base, picked, mark);
            commit();
            onChange();
        },
        /** Lets go of what is picked or chosen. */
        drop(): void {
            picked = undefined;
            chosen = undefined;
            onChange();
        },
        /** `erases` is for the right button. */
        press(at: Point, erases: boolean): void {
            if (drag) return;
            const cell = toCell(at);
            pointer = at;
            if (tool === 'draw') {
                if (shape === 'brush') {
                    drag = { type: 'brush', last: cell, cells: [cell], erases };
                    drawing = settle(paint(base, [cell], !erases));
                } else
                    drag = { type: 'area', shape, from: cell, area: spanArea(cell, cell), erases };
                return onChange();
            }
            const current = getPicked();
            if (!erases && picked !== undefined && current && canResize(current)) {
                const corners = listCorners(current);
                const near = corners.findIndex(
                    ({ x, y }) => Math.hypot(x - at.x, y - at.y) < CORNER_REACH,
                );
                // The one across from it stays.
                const anchor = near < 0 ? undefined : corners[3 - near];
                if (anchor) {
                    drag = { type: 'resize', index: picked, anchor };
                    return onChange();
                }
            }
            const index = findThing(drawing, cell.column, cell.row);
            const thing = drawing.things[index];
            picked = thing && index;
            if (thing && erases) remove(index);
            else if (thing)
                drag = {
                    type: 'move',
                    index,
                    held: { x: at.x - thing.column, y: at.y - thing.row },
                };
            else if (chosen && !erases) {
                drag = { type: 'add', thing: chosen };
                update(at);
                if (canResize(chosen) && picked !== undefined)
                    drag = { type: 'size', from: cell, isPulled: false };
            }
            onChange();
        },
        /** Takes something from the palette, which goes where the pointer goes. */
        take(thing: Thing): void {
            tool = 'place';
            picked = undefined;
            drag = { type: 'add', thing: withMark(thing) };
            onChange();
        },
        move(at: Point): void {
            pointer = at;
            update(at);
            onChange();
        },
        /** The pointer isn't over the plan any more. */
        leave(): void {
            pointer = undefined;
            onChange();
        },
        release(): void {
            if (!drag) return;
            if (drag.type === 'area') {
                const cells = listShapeCells(drag.shape, drag.area);
                drawing = settle(paint(base, cells, !drag.erases));
            }
            drag = undefined;
            commit();
            // Its corners would be in the way of the next one.
            if (chosen) picked = undefined;
            onChange();
        },
        removePicked(): void {
            if (picked === undefined || drag) return;
            remove(picked);
            onChange();
        },
        /** Changes all of it at once, such as to turn it. */
        change(how: (drawing: Drawing) => Drawing): void {
            if (drag) return;
            drawing = how(base);
            picked = undefined;
            commit();
            onChange();
        },
    };
}
