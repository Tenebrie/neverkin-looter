import { DRAWING_SPACE } from '../net/roomChanges.ts';
import type { Cell } from '../sim/roomPlan.ts';
import type { Area, Drawing, Thing } from './drawing.ts';
import { canBeFloor, canResize, isFloor, listCells } from './drawing.ts';
import { PLAN_COLORS, THING_COLORS } from './planColors.ts';
import type { PlanSpot } from './planView.ts';
import { ICON_GRID, MARK_LOOKS } from './tileIcons.ts';

// How the plan looks, from above.

/** What is being drawn or about to be. */
export type Outline =
    | { type: 'cell'; cell: Cell; erases: boolean }
    | { type: 'area'; area: Area; cells: readonly Cell[]; erases: boolean }
    /** What the next click places, where it would land, or under the pointer if it fits nowhere. */
    | { type: 'thing'; thing: Thing; fits: boolean };

export interface PlanScene {
    drawing: Drawing;
    /** Cells with something wrong. */
    marked: readonly Cell[];
    /** By its place in `things`. */
    picked: number | undefined;
    outline: Outline | undefined;
    /** Where the drawing area lies, see `placePlan`. */
    spot: PlanSpot;
}

/** How many metres a cell has. */
const CELL_METRES = 2;
/** The side of the handles at the corners of what can be resized, in pixels. */
const HANDLE = 10;

/** How large an area is in the game. */
export const describeSize = ({ columns, rows }: Area): string =>
    `${columns * CELL_METRES} × ${rows * CELL_METRES} m`;

export const listCorners = ({ column, row, columns, rows }: Area) =>
    [
        { x: column, y: row },
        { x: column + columns, y: row },
        { x: column, y: row + rows },
        { x: column + columns, y: row + rows },
    ] as const;

/** Fills the shape of something, in the colour that the pen has. */
function paintThing(pen: CanvasRenderingContext2D, thing: Thing, cell: number): void {
    const { column, row, columns, rows, kind } = thing;
    const fillBlock = (area: Area) => {
        const gap = cell * 0.09;
        pen.beginPath();
        pen.roundRect(
            area.column * cell + gap,
            area.row * cell + gap,
            area.columns * cell - 2 * gap,
            area.rows * cell - 2 * gap,
            cell * 0.16,
        );
        pen.fill();
    };
    if (kind === 'door') return fillBlock(thing);
    if (kind === 'piece') {
        // One for each that stands there.
        const isOne = thing.piece.fills === 'block';
        for (const one of isOne ? [thing] : listCells(thing))
            fillBlock({
                columns: isOne ? columns : 1,
                rows: isOne ? rows : 1,
                column: one.column,
                row: one.row,
            });
        return;
    }
    if (kind === 'group' || kind === 'pillar') {
        pen.beginPath();
        pen.arc((column + 0.5) * cell, (row + 0.5) * cell, cell * 0.42, 0, 2 * Math.PI);
        pen.fill();
        return;
    }
    pen.save();
    pen.translate(column * cell, row * cell);
    pen.scale(cell / ICON_GRID, cell / ICON_GRID);
    pen.fill(new Path2D(MARK_LOOKS[kind].icon), 'evenodd');
    pen.restore();
}

/** Paints all of it, on a canvas that is `ratio` times as fine as the page. */
export function paintPlan(canvas: HTMLCanvasElement, ratio: number, scene: PlanScene): void {
    const pen = canvas.getContext('2d');
    if (!pen) return;
    const { drawing, marked, picked, outline, spot } = scene;
    const { cell } = spot;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.translate(spot.left, spot.top);
    const fillCell = ({ column, row }: Cell, color: string) => {
        pen.fillStyle = color;
        pen.fillRect(column * cell, row * cell, cell, cell);
    };
    const side = cell * DRAWING_SPACE;
    pen.fillStyle = PLAN_COLORS.area;
    pen.fillRect(0, 0, side, side);
    const isNextToFloor = (column: number, row: number) =>
        [-1, 0, 1].some((x) => [-1, 0, 1].some((y) => isFloor(drawing, column + x, row + y)));
    for (let row = 0; row < DRAWING_SPACE; row++)
        for (let column = 0; column < DRAWING_SPACE; column++)
            if (isFloor(drawing, column, row))
                fillCell({ column, row }, PLAN_COLORS.floor[(column + row) % 2 === 0 ? 1 : 0]);
            else if (isNextToFloor(column, row)) fillCell({ column, row }, PLAN_COLORS.wall);
    for (const one of marked) fillCell(one, PLAN_COLORS.wrong);

    pen.strokeStyle = PLAN_COLORS.lines;
    pen.lineWidth = 1;
    pen.beginPath();
    for (let at = 0; at <= DRAWING_SPACE; at++) {
        pen.moveTo(at * cell, 0);
        pen.lineTo(at * cell, side);
        pen.moveTo(0, at * cell);
        pen.lineTo(side, at * cell);
    }
    pen.stroke();

    let groups = 0;
    for (const thing of drawing.things) {
        pen.fillStyle = THING_COLORS[thing.kind];
        paintThing(pen, thing, cell);
        if (thing.kind !== 'group') continue;
        pen.fillStyle = PLAN_COLORS.number;
        pen.font = `700 ${cell * 0.58}px 'Source Sans 3', system-ui, sans-serif`;
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.fillText(`${++groups}`, (thing.column + 0.5) * cell, (thing.row + 0.54) * cell);
    }

    const thing = picked === undefined ? undefined : drawing.things[picked];
    if (thing) {
        const { column, row, columns, rows } = thing;
        pen.strokeStyle = PLAN_COLORS.picked;
        pen.lineWidth = 2;
        pen.setLineDash([5, 4]);
        pen.strokeRect(column * cell, row * cell, columns * cell, rows * cell);
        pen.setLineDash([]);
        pen.fillStyle = PLAN_COLORS.picked;
        if (canResize(thing))
            for (const { x, y } of listCorners(thing))
                pen.fillRect(x * cell - HANDLE / 2, y * cell - HANDLE / 2, HANDLE, HANDLE);
    }

    if (outline?.type === 'thing') {
        const { thing: ghost, fits } = outline;
        pen.globalAlpha = 0.6;
        pen.fillStyle = fits ? THING_COLORS[ghost.kind] : PLAN_COLORS.erased;
        paintThing(pen, ghost, cell);
        pen.globalAlpha = 1;
        pen.strokeStyle = fits ? PLAN_COLORS.picked : PLAN_COLORS.erased;
        pen.lineWidth = 1.5;
        const { column, row, columns, rows } = ghost;
        pen.strokeRect(column * cell, row * cell, columns * cell, rows * cell);
    } else if (outline?.type === 'area') {
        for (const one of outline.cells)
            fillCell(one, outline.erases ? PLAN_COLORS.erasedCells : PLAN_COLORS.drawn);
        const { column, row } = outline.area;
        pen.font = "600 14px 'Source Sans 3', system-ui, sans-serif";
        pen.textAlign = 'left';
        pen.textBaseline = 'bottom';
        pen.fillStyle = PLAN_COLORS.picked;
        pen.fillText(describeSize(outline.area), column * cell, row * cell - 5);
    } else if (outline && canBeFloor(outline.cell)) {
        const { column, row } = outline.cell;
        pen.strokeStyle = outline.erases ? PLAN_COLORS.erased : PLAN_COLORS.picked;
        pen.lineWidth = 1.5;
        pen.strokeRect(column * cell, row * cell, cell, cell);
    }
}
