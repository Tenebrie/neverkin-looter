import { DRAWING_SPACE } from '../net/roomChanges.ts';
import type { Cell, RoomPiece, RoomPlan } from '../sim/roomPlan.ts';
import { DOOR_SIGNS, getDoorMark, mirrorRoom, turnRoom } from '../sim/roomPlan.ts';
import type { Area, Drawing, MarkKind, Thing } from './drawing.ts';
import { covers, emptyDrawing, getFrame, isFloor, listCells } from './drawing.ts';

// Between a drawing and the characters that it is saved as, see `RoomPlan`. Only here does the workshop know those.

/** A room as it is saved, and where it lies on the drawing area. */
export interface PlacedPlan {
    plan: RoomPlan;
    at: Cell;
}

const SIGNS = {
    pillar: 'o',
    clutter: 'c',
    water: '~',
    chest: '$',
    arrival: '@',
    boss: '*',
} as const satisfies Record<Exclude<MarkKind, 'group' | 'door'>, string>;
const KINDS = new Map<string, keyof typeof SIGNS>(
    Object.entries(SIGNS).map(([kind, sign]) => [sign, kind as keyof typeof SIGNS]),
);

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

const isSamePiece = (a: RoomPiece, b: RoomPiece) =>
    (['prop', 'fills', 'turn', 'scale', 'ground'] as const).every((key) => a[key] === b[key]) &&
    String(a.perPlayer) === String(b.perPlayer);

const touches = (a: Thing, b: Thing) => {
    const around = {
        ...{ column: a.column - 1, row: a.row - 1 },
        ...{ columns: a.columns + 2, rows: a.rows + 2 },
    };
    return listCells(b).some(({ column, row }) => covers(around, column, row));
};

/** A letter for every piece: the same for the same, but another for each of those that would become one block. */
function giveLetters(things: readonly Thing[]) {
    const given: { thing: Thing; piece: RoomPiece; letter: string }[] = [];
    for (const thing of things) {
        if (thing.kind !== 'piece') continue;
        const { piece } = thing;
        const canShare = (letter: string) =>
            given
                .filter((other) => other.letter === letter)
                .every(
                    (other) =>
                        isSamePiece(other.piece, piece) &&
                        (piece.fills !== 'block' || !touches(other.thing, thing)),
                );
        // Those that have one already keep it, whichever comes first.
        const isMeant = (letter: string) =>
            !things.some(
                (other) =>
                    other.kind === 'piece' &&
                    other.letter === letter &&
                    !isSamePiece(other.piece, piece),
            );
        const known = given.filter((other) => isSamePiece(other.piece, piece));
        const wanted = [
            ...(thing.letter === undefined ? [] : [thing.letter]),
            ...known.map(({ letter }) => letter),
            piece.prop.charAt(0).toUpperCase(),
            ...LETTERS,
        ];
        const letter =
            wanted.find((one) => LETTERS.includes(one) && isMeant(one) && canShare(one)) ?? 'Z';
        given.push({ thing, piece, letter });
    }
    return given;
}

/** A drawing as it is saved. Without any floor, its plan is empty. */
export function toPlan(drawing: Drawing, turns: RoomPlan['turns']): PlacedPlan {
    const frame = getFrame(drawing);
    if (!frame) return { plan: { turns, plan: [] }, at: { column: 0, row: 0 } };
    const letters = giveLetters(drawing.things);
    let groups = 0;
    const signs = new Map<string, string>();
    for (const thing of drawing.things) {
        const getSign = () => {
            if (thing.kind === 'group') return `${++groups}`;
            if (thing.kind === 'door') return DOOR_SIGNS[thing.mark];
            if (thing.kind !== 'piece') return SIGNS[thing.kind];
            return letters.find((one) => one.thing === thing)?.letter ?? '#';
        };
        const sign = getSign();
        for (const { column, row } of listCells(thing)) signs.set(`${column},${row}`, sign);
    }
    const plan = Array.from({ length: frame.rows }, (_, y) =>
        Array.from({ length: frame.columns }, (_, x) => {
            const [column, row] = [frame.column + x, frame.row + y];
            return signs.get(`${column},${row}`) ?? (isFloor(drawing, column, row) ? '.' : '#');
        }).join(''),
    );
    const pieces = Object.fromEntries(
        letters
            .map(({ letter, piece }) => [letter, piece] as const)
            .sort(([a], [b]) => a.localeCompare(b)),
    );
    return {
        plan: { turns, plan, ...(letters.length > 0 && { pieces }) },
        at: { column: frame.column, row: frame.row },
    };
}

const WHOLE_SPACE: Area = { column: 0, row: 0, columns: DRAWING_SPACE, rows: DRAWING_SPACE };

/** The place for a room in the middle of an area, as far as it fits on the drawing area. */
function centre({ plan }: RoomPlan, within = WHOLE_SPACE): Cell {
    // Cut rather than rounded down, so that turning it on and on leaves it where it was.
    const place = (start: number, length: number, size: number) =>
        Math.max(0, Math.min(DRAWING_SPACE - size, start + Math.trunc((length - size) / 2)));
    return {
        column: place(within.column, within.columns, plan[0]?.length ?? 0),
        row: place(within.row, within.rows, plan.length),
    };
}

/** Every block of one letter or of water that is a rectangle as one thing, and those of another shape in parts. */
function readBlocks({ plan, pieces = {} }: RoomPlan): Thing[] {
    const seen = new Set<string>();
    return plan.flatMap((line, top) =>
        [...line].flatMap((letter, left): Thing[] => {
            const piece = Object.hasOwn(pieces, letter) ? pieces[letter] : undefined;
            const isWater = letter === SIGNS.water;
            if (!(piece || isWater) || seen.has(`${left},${top}`)) return [];
            const isSame = (column: number, row: number) =>
                plan[row]?.[column] === letter && !seen.has(`${column},${row}`);
            let columns = 1;
            while (isSame(left + columns, top)) columns++;
            let rows = 1;
            const isFull = (row: number) =>
                Array.from({ length: columns }, (_, x) => isSame(left + x, row)).every(Boolean);
            while (isFull(top + rows)) rows++;
            const area = { column: left, row: top, columns, rows };
            for (const { column, row } of listCells(area)) seen.add(`${column},${row}`);
            return [piece ? { kind: 'piece', piece, letter, ...area } : { kind: 'water', ...area }];
        }),
    );
}

/** The drawing of a room that was saved, in the middle of the drawing area unless told where. */
export function fromPlan(plan: RoomPlan, at: Cell = centre(plan)): Drawing {
    const marks: { thing: Thing; order: number }[] = [];
    const floor = emptyDrawing.floor.map((line) => [...line]);
    for (const [row, line] of plan.plan.entries())
        for (const [column, sign] of [...line].entries()) {
            const target = floor[row + at.row];
            const mark = getDoorMark(sign);
            if (target && sign !== '#' && !mark) target[column + at.column] = true;
            const cell = { column, row, columns: 1, rows: 1 };
            if (/[1-9]/.test(sign)) {
                marks.push({ thing: { kind: 'group', ...cell }, order: Number(sign) });
                continue;
            }
            if (mark) {
                const isDoorAt = (x: number, y: number) => plan.plan[y]?.[x] === sign;
                // The first cell of a door speaks for all of it.
                if (isDoorAt(column - 1, row) || isDoorAt(column, row - 1)) continue;
                const size = isDoorAt(column + 1, row) ? { columns: 2 } : { rows: 2 };
                marks.push({ thing: { kind: 'door', mark, ...cell, ...size }, order: 0 });
                continue;
            }
            const kind = KINDS.get(sign);
            if (kind && kind !== 'water') marks.push({ thing: { kind, ...cell }, order: 0 });
        }
    const things = [
        ...readBlocks(plan),
        ...marks.sort((a, b) => a.order - b.order).map(({ thing }) => thing),
    ].map((thing) => ({ ...thing, column: thing.column + at.column, row: thing.row + at.row }));
    return { floor, things };
}

/** A turn within one round, and none at all where there is nothing to say. */
const tidyPieces = (plan: RoomPlan): RoomPlan => {
    if (!plan.pieces) return plan;
    const tidy = ({ turn, ...piece }: RoomPiece): RoomPiece => {
        if (turn === undefined || typeof turn === 'string')
            return { ...piece, ...(turn !== undefined && { turn }) };
        const quarters = (((turn / (Math.PI / 2)) % 4) + 4) % 4;
        const whole = Math.round(quarters);
        const isWhole = Math.abs(quarters - whole) < 1e-9;
        const left = isWhole ? whole % 4 : quarters;
        return left === 0 ? piece : { ...piece, turn: left * (Math.PI / 2) };
    };
    return {
        ...plan,
        pieces: Object.fromEntries(
            Object.entries(plan.pieces).map(([letter, piece]) => [letter, tidy(piece)]),
        ),
    };
};

/** Turns or mirrors a drawing as the game does it, around its middle. */
function change(drawing: Drawing, how: (plan: RoomPlan) => RoomPlan): Drawing {
    const frame = getFrame(drawing);
    if (!frame) return drawing;
    const next = tidyPieces(how(toPlan(drawing, 'any').plan));
    return fromPlan(next, centre(next, frame));
}

/** By a quarter, clockwise as it is seen. */
export const turnDrawing = (drawing: Drawing): Drawing =>
    change(drawing, (plan) => turnRoom(turnRoom(turnRoom(plan))));
export const mirrorDrawing = (drawing: Drawing): Drawing => change(drawing, mirrorRoom);
