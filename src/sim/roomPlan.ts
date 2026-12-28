// Rooms are drawn as a grid of characters. This is the only way from a drawing to a room, for the game, for
// tests and for tools, so all of them agree on what a drawing means, and on what is wrong with it.

/**
 * How a room may be turned as it is used: in all eight ways, mirrored left to right and by half a turn, so that what lies
 * across the picture always does, only mirrored left to right, or not at all. The camera always looks from the bottom
 * of the plan.
 */
export const TURNS = ['any', 'half', 'mirrored', 'fixed'] as const;
export type Turns = (typeof TURNS)[number];

/** What a capital letter stands for. */
export type RoomPiece<Kind extends string = string> = {
    /** Key into `Content.props`. */
    prop: Kind;
    /**
     * As for props, or `mixed` for a different quarter turn from one to the next, or towards the end of the dungeon,
     * where the boss is, from wherever it stands.
     */
    turn?: number | 'mixed' | 'end';
    /** As for props. */
    scale?: number;
    /** More props in the same place, of which the first is there with one player, the first two with two, and so on. */
    perPlayer?: readonly Kind[];
} & (
    | {
          /** Whether one stands in the middle of each block of that letter, which has to be a rectangle, or one on every cell. */
          fills: 'block' | 'cell';
          /** What it stands in, which is floor unless told. Around it, water has no railing. */
          ground?: 'water';
      }
    | {
          /** One on every cell, small enough to walk around it there. */
          fills: 'spot';
          ground?: undefined;
      }
);

/**
 * A room as it is drawn and saved. Each character is a cell, and the first line is the furthest from the camera:
 *
 * - `#` wall, `.` floor, `o` a pillar, `c` clutter, which one can walk through.
 * - `+` a door: two cells side by side on the outer edge, with floor behind them. One that isn't used becomes wall.
 *   Doors on the same side begin a multiple of 4 cells apart, so that those of two rooms can meet.
 * - `=` a door that only the main path uses, which leads from the entrance to the boss, or a shortcut of it.
 * - `-` a door that only leads between the main path and a side room.
 * - `1` to `9` where groups of monsters stand, the main one at 1. A room has none, or three and more.
 * - `~` water, which nobody can walk or leap over, though everyone sees and shoots over it.
 * - `@` where players arrive, `*` the boss, `$` the chest that is there if it is a side room.
 * - A capital letter is a cell of something large, which nobody can walk through, see `Dungeon.rows`. A block of the same letter is
 *   one of it, or full of it. Something small that fills only a spot leaves its cell free to walk.
 */
export interface RoomPlan<Kind extends string = string> {
    plan: readonly string[];
    turns: Turns;
    /** What the capital letters are. */
    pieces?: Readonly<Record<string, RoomPiece<Kind>>>;
}

/** Counted from 0, at the top left. */
export interface Cell {
    column: number;
    row: number;
}

export type Side = 'top' | 'right' | 'bottom' | 'left';

export const SIDES: Readonly<Record<Side, { x: number; y: number; opposite: Side }>> = {
    top: { x: 0, y: -1, opposite: 'bottom' },
    right: { x: 1, y: 0, opposite: 'left' },
    bottom: { x: 0, y: 1, opposite: 'top' },
    left: { x: -1, y: 0, opposite: 'right' },
};

/** What may lead through a door: any path, only the main one with its shortcuts, or only one to a side room. */
export type DoorMark = 'any' | 'main' | 'side';

/** How each kind of door is drawn. */
export const DOOR_SIGNS = {
    any: '+',
    main: '=',
    side: '-',
} as const satisfies Record<DoorMark, string>;

const DOOR_MARKS = new Map<string, DoorMark>(
    Object.entries(DOOR_SIGNS).map(([mark, sign]) => [sign, mark as DoorMark]),
);
/** What a character says about a door, or undefined if it is none. */
export const getDoorMark = (sign: string): DoorMark | undefined => DOOR_MARKS.get(sign);

/** Two cells wide. `column` and `row` are its first cell, from the top left. */
export interface Door extends Cell {
    side: Side;
    mark: DoorMark;
}

export interface PlacedPiece extends Pick<RoomPiece, 'prop' | 'scale' | 'perPlayer'>, Cell {
    turn?: number | 'end';
    /** How many cells it covers, from its first one on. */
    columns: number;
    rows: number;
}

/** What a room is for, other than a fight or a rest on the way. */
export type Purpose = Cell & { is: 'arrival' | 'boss' | 'chest' };

export interface Room {
    /** Of all of it, with its outer walls. */
    columns: number;
    /** One line per row, as in `Dungeon.rows`, with all of its doors shut. */
    rows: readonly string[];
    doors: readonly Door[];
    /** Where groups of monsters stand, the main one first. A quiet room has none. */
    groups: readonly Cell[];
    pillars: readonly Cell[];
    clutter: readonly Cell[];
    pieces: readonly PlacedPiece[];
    purpose?: Purpose;
}

/** Something wrong with a drawing. `row` and `column` count from 1, as in an editor. */
export interface RoomProblem {
    row: number;
    column: number;
    text: string;
}

export type ParsedRoom =
    { room: Room; problems: readonly [] } | { room?: undefined; problems: readonly RoomProblem[] };

const PURPOSES = { '@': 'arrival', '*': 'boss', $: 'chest' } as const;
const isPurpose = (value: string): value is keyof typeof PURPOSES => value in PURPOSES;
const isLetter = (value: string) => /^[A-Z]$/.test(value);
const isGroup = (value: string) => /^[1-9]$/.test(value);
const WATER = '~';
type Pieces = NonNullable<RoomPlan['pieces']>;
const findPiece = (pieces: Pieces, value: string): RoomPiece | undefined =>
    Object.hasOwn(pieces, value) ? pieces[value] : undefined;
/** Whether one can stand there. */
const isWalkableIn = (pieces: Pieces, value: string): boolean =>
    value === '.' ||
    value === 'c' ||
    isGroup(value) ||
    isPurpose(value) ||
    findPiece(pieces, value)?.fills === 'spot';
const DOOR_WIDTH = 2;
/** Doors on the same side of a room begin a multiple of this many cells apart. Turning a room keeps that. */
export const DOOR_STEP = 4;
/** The fewest places that a fight needs, as a room holds up to three packs. */
const FEWEST_GROUPS = 3;

/** What a character of a plan is in `Dungeon.rows`. */
function toGround(pieces: Pieces, value: string): string {
    if (isWalkableIn(pieces, value)) return '.';
    if (value === 'o' || value === WATER) return value;
    if (!isLetter(value)) return '#';
    return findPiece(pieces, value)?.ground === 'water' ? ',' : 'x';
}

/** A drawing with everything that is wrong with it, and the room as far as it makes sense. */
interface RoomReading {
    /** Missing if the rows don't line up, or there are none. */
    sketch?: Room;
    problems: RoomProblem[];
}

function readRoom({ plan, pieces = {} }: RoomPlan): RoomReading {
    const problems: RoomProblem[] = [];
    const isWalkable = (value: string) => isWalkableIn(pieces, value);
    const report = ({ column, row }: Cell, text: string) =>
        problems.push({ row: row + 1, column: column + 1, text });
    const columns = plan[0]?.length ?? 0;
    if (columns === 0) report({ column: 0, row: 0 }, 'The plan is empty');
    for (const [row, line] of plan.entries())
        if (line.length !== columns)
            report(
                { column: Math.min(line.length, columns), row },
                `This row has ${line.length} cells, and the first has ${columns}`,
            );
    // Where anything is can't be told from rows that don't line up.
    if (problems.length > 0) return { problems };

    const at = (column: number, row: number) => plan[row]?.[column] ?? '#';
    const cells = plan.flatMap((line, row) => [...line].map((_, column) => ({ column, row })));
    const valueOf = ({ column, row }: Cell) => at(column, row);
    const find = (matches: (value: string) => boolean) =>
        cells.filter((cell) => matches(valueOf(cell)));
    const sidesOf = ({ column, row }: Cell): Side[] => [
        ...(row === 0 ? (['top'] as const) : []),
        ...(column === columns - 1 ? (['right'] as const) : []),
        ...(row === plan.length - 1 ? (['bottom'] as const) : []),
        ...(column === 0 ? (['left'] as const) : []),
    ];

    for (const cell of cells) {
        const value = valueOf(cell);
        if (isLetter(value)) {
            const piece = findPiece(pieces, value);
            if (!piece) report(cell, `Nothing says what ${value} is`);
            else if (sidesOf(cell).length > 0 && (piece.fills === 'spot' || piece.ground))
                report(cell, 'The outer edge can only be wall, doors or something large');
        } else if (!`#o${WATER}`.includes(value) && !getDoorMark(value) && !isWalkable(value)) {
            report(cell, `"${value}" means nothing`);
        } else if (value !== '#' && !getDoorMark(value) && sidesOf(cell).length > 0) {
            report(cell, 'The outer edge can only be wall, doors or something large');
        }
    }

    const doors: Door[] = [];
    const doorCells = find((value) => getDoorMark(value) !== undefined);
    for (const cell of doorCells) {
        const sign = valueOf(cell);
        const [side, corner] = sidesOf(cell);
        if (!side || corner) {
            report(
                cell,
                side ? 'A door can not be in a corner' : 'A door has to be on the outer edge',
            );
            continue;
        }
        const [alongX, alongY] = SIDES[side].x === 0 ? [1, 0] : [0, 1];
        const { column, row } = cell;
        // The first cell of a door speaks for all of it.
        if (at(column - alongX, row - alongY) === sign) continue;
        let width = 1;
        while (at(column + alongX * width, row + alongY * width) === sign) width++;
        if (width !== DOOR_WIDTH) {
            report(cell, `This door is ${width} wide, rather than ${DOOR_WIDTH}`);
            continue;
        }
        const isFree = [0, 1].every((step) =>
            isWalkable(
                at(column + alongX * step - SIDES[side].x, row + alongY * step - SIDES[side].y),
            ),
        );
        if (!isFree) {
            report(cell, 'There is no floor behind this door');
            continue;
        }
        // From the one before it, so that moving either of the two that are named helps.
        const last = doors.findLast((door) => door.side === side);
        const apart = last ? column - last.column + row - last.row : 0;
        if (apart % DOOR_STEP !== 0)
            report(
                cell,
                `Doors on one side start ${DOOR_STEP}, ${DOOR_STEP * 2} or ${DOOR_STEP * 3} cells apart, and so on. ` +
                    `This one starts ${apart} after the last`,
            );
        doors.push({ side, mark: getDoorMark(sign) ?? 'any', column, row });
    }
    if (doorCells.length === 0) report({ column: 0, row: 0 }, 'The room has no door');

    /** Everything in one piece with a cell, which counts as visited from then on. */
    const fill = (from: Cell, visited: Set<number>, fits: (value: string) => boolean): Cell[] => {
        const found: Cell[] = [];
        const edge = [from];
        for (let cell = edge.pop(); cell; cell = edge.pop()) {
            const index = cell.row * columns + cell.column;
            if (visited.has(index) || !fits(valueOf(cell))) continue;
            visited.add(index);
            found.push(cell);
            for (const { x, y } of Object.values(SIDES))
                edge.push({ column: cell.column + x, row: cell.row + y });
        }
        return found;
    };

    // All floor is in one piece, or else some of it can't be reached from some door.
    const reached = new Set<number>();
    const [firstDoor] = doors;
    if (firstDoor) {
        const { x, y } = SIDES[firstDoor.side];
        const { column, row } = firstDoor;
        fill({ column: column - x, row: row - y }, reached, isWalkable);
        for (const cell of find(isWalkable))
            if (fill(cell, reached, isWalkable).length > 0)
                report(cell, 'This floor can not be reached from every door');
    }

    const placed: PlacedPiece[] = [];
    const place = (
        { prop, scale, turn, perPlayer }: RoomPiece,
        area: Omit<PlacedPiece, 'prop' | 'scale' | 'turn'>,
    ) => {
        // Different from those on all four sides.
        const quarters = (area.column + area.row * 2) % 4;
        const angle = turn === 'mixed' ? quarters * (Math.PI / 2) : turn;
        placed.push({
            ...{ prop, ...area },
            ...(scale !== undefined && { scale }),
            ...(perPlayer && { perPlayer }),
            ...(angle !== undefined && { turn: angle }),
        });
    };
    const covered = new Set<number>();
    for (const cell of find(isLetter)) {
        const letter = valueOf(cell);
        const block = fill(cell, covered, (value) => value === letter);
        const piece = pieces[letter];
        if (block.length === 0 || !piece) continue;
        if (piece.fills !== 'block') {
            for (const one of block) place(piece, { ...one, columns: 1, rows: 1 });
            continue;
        }
        const left = Math.min(...block.map(({ column }) => column));
        const top = Math.min(...block.map(({ row }) => row));
        const size = {
            columns: Math.max(...block.map(({ column }) => column)) - left + 1,
            rows: Math.max(...block.map(({ row }) => row)) - top + 1,
        };
        if (size.columns * size.rows === block.length)
            place(piece, { ...size, column: left, row: top });
        else
            report(
                cell,
                `This block of ${letter} is not a rectangle, so one of it can not fill it`,
            );
    }

    const groups = find(isGroup).sort((a, b) => Number(valueOf(a)) - Number(valueOf(b)));
    for (const [index, cell] of groups.entries()) {
        const before = groups[index - 1];
        const value = Number(valueOf(cell));
        const last = before ? Number(valueOf(before)) : 0;
        if (value === last) report(cell, `There are several groups ${value}`);
        else if (value !== last + 1) report(cell, `There is a group ${value}, but no ${value - 1}`);
    }
    const [firstGroup] = groups;
    if (firstGroup && groups.length < FEWEST_GROUPS)
        report(
            firstGroup,
            `Monsters need no place at all or at least ${FEWEST_GROUPS}, and there are ${groups.length}`,
        );

    const [purpose, ...others] = find(isPurpose).map((cell): Purpose => {
        const value = valueOf(cell);
        return { ...cell, is: isPurpose(value) ? PURPOSES[value] : 'chest' };
    });
    for (const other of others) report(other, 'A room has only one of @, * and $, and only once');
    if (firstGroup && purpose && purpose.is !== 'chest')
        report(firstGroup, `Groups have no place in a room for the ${purpose.is}`);

    return {
        problems: problems.sort((a, b) => a.row - b.row || a.column - b.column),
        sketch: {
            columns,
            rows: plan.map((line) => [...line].map((value) => toGround(pieces, value)).join('')),
            doors,
            groups,
            pillars: find((value) => value === 'o'),
            clutter: find((value) => value === 'c'),
            pieces: placed,
            ...(purpose && { purpose }),
        },
    };
}

/** Reads a drawing, or says everything that is wrong with it. */
export function parseRoom(def: RoomPlan): ParsedRoom {
    const { sketch, problems } = readRoom(def);
    return sketch && problems.length === 0 ? { room: sketch, problems: [] } : { problems };
}

/**
 * The room of a drawing without what is wrong with it, for tools that show one while it is drawn. Undefined if there
 * is nothing to show. For anything else, see `parseRoom`.
 */
export const sketchRoom = (def: RoomPlan): Room | undefined => readRoom(def).sketch;

/** The room of a drawing that has to be right, or an error that lists all that isn't. */
export function getRoom(def: RoomPlan): Room {
    const { room, problems } = parseRoom(def);
    if (room) return room;
    const list = problems.map(({ row, column, text }) => `row ${row}, column ${column}: ${text}`);
    throw new Error(`This room is drawn wrong:\n${[...list, ...def.plan].join('\n')}`);
}

const mapPieces = (
    { pieces }: RoomPlan,
    turn: (turn: number) => number,
): Pick<RoomPlan, 'pieces'> =>
    pieces
        ? {
              pieces: Object.fromEntries(
                  Object.entries(pieces).map(([letter, piece]) => [
                      letter,
                      typeof piece.turn === 'string'
                          ? piece
                          : { ...piece, turn: turn(piece.turn ?? 0) },
                  ]),
              ),
          }
        : {};

/** Left to right. Models can't be mirrored, so what stands there is turned to face the other way. */
export const mirrorRoom = (def: RoomPlan): RoomPlan => ({
    ...def,
    plan: def.plan.map((line) => [...line].reverse().join('')),
    // Subtracted, because -0 would arrive as 0 at the clients.
    ...mapPieces(def, (turn) => 0 - turn),
});

/** By a quarter, counterclockwise as seen from above, as `Prop.turn` goes. */
export const turnRoom = (def: RoomPlan): RoomPlan => {
    const columns = def.plan[0]?.length ?? 0;
    return {
        ...def,
        plan: Array.from({ length: columns }, (_, row) =>
            def.plan.map((line) => line[columns - 1 - row] ?? '#').join(''),
        ),
        ...mapPieces(def, (turn) => turn + Math.PI / 2),
    };
};

/** Every way in which this room may be used, as drawn first. */
export function listTurnings(def: RoomPlan): Room[] {
    if (def.turns === 'fixed') return [getRoom(def)];
    const mirrored = [def, mirrorRoom(def)];
    if (def.turns === 'mirrored') return mirrored.map(getRoom);
    if (def.turns === 'half')
        return mirrored.flatMap((one) => [one, turnRoom(turnRoom(one))]).map(getRoom);
    return mirrored
        .flatMap((one) => {
            const quarter = turnRoom(one);
            const half = turnRoom(quarter);
            return [one, quarter, half, turnRoom(half)];
        })
        .map(getRoom);
}
