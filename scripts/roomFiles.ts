import { format, resolveConfig } from 'prettier';
import ts from 'typescript';
import type { PlaceDef } from '../src/content/definePlace.ts';
import type { RoomChange } from '../src/net/roomChanges.ts';
import { getRoomTitle, isRoomName } from '../src/net/roomChanges.ts';
import type { Rooms } from '../src/riftWorkshop/roomDraft.ts';
import {
    applyRoomChanges,
    applyWeights,
    buildChoices,
    isSameRoom,
    readWeights,
} from '../src/riftWorkshop/roomDraft.ts';
import { listMissingRooms } from '../src/sim/roomWalk.ts';
import type { RoomPiece, RoomPlan } from '../src/sim/roomPlan.ts';
import { listTurnings, parseRoom } from '../src/sim/roomPlan.ts';

// Writes what the rift workshop sent into the code: the file of each room, the list of all of them, and the places that
// have them. It only ever changes what is about the rooms, and leaves comments as they are.

/** What there is now. */
export interface RoomSource {
    rooms: Rooms;
    places: Readonly<Record<string, Pick<PlaceDef, 'rooms' | 'layout'>>>;
    /** Every prop that a piece can be. */
    props: readonly string[];
    /** A file of the repository, by its path from the root. */
    read: (path: string) => string;
}

export const ALL_ROOMS = 'src/content/allRooms.ts';
export const getRoomPath = (room: string) => `src/content/rooms/${room}.ts`;
export const getPlacePath = (place: string) => `src/content/places/${place}.ts`;

type RoomEdit = Extract<RoomChange, { type: 'room' }>;
type WeightEdit = Extract<RoomChange, { type: 'weight' }>;

/** Why these changes can't go into the code, in a sentence each. */
export function listObstacles(
    changes: readonly RoomChange[],
    { rooms, places, props }: Omit<RoomSource, 'read'>,
): string[] {
    const said: string[] = [];
    const next = applyRoomChanges(rooms, changes);
    for (const change of changes) {
        const { room } = change;
        const say = (text: string) => said.push(`${room}: ${text}`);
        if (change.type === 'weight') {
            const place = Object.hasOwn(places, change.place) ? places[change.place] : undefined;
            if (!place) {
                say(`There is no place ${change.place}`);
                continue;
            }
            if (!Object.hasOwn(next, room)) say('There is no such room');
            const now = readWeights(rooms, place.rooms)[room] ?? null;
            if (now !== change.from && now !== change.to)
                say(`Its weight in ${change.place} has changed since`);
            continue;
        }
        const { from, to } = change;
        const now = Object.hasOwn(rooms, room) ? rooms[room] : undefined;
        if (!isRoomName(room)) say('It can’t have this name in the code');
        // The file system may not tell them apart.
        const twin = Object.keys(rooms).find(
            (name) => name !== room && name.toLowerCase() === room.toLowerCase(),
        );
        if (twin !== undefined) say(`Its name is too much like ${twin}`);
        const isAsBefore = now && from ? isSameRoom(now, from) : !now && !from;
        if (!isAsBefore && !(now && isSameRoom(now, to)))
            say('It has changed in the code since it was drawn');
        const { problems } = parseRoom(to);
        for (const { row, column, text } of problems) say(`${text} (row ${row}, column ${column})`);
        if (problems.length === 0)
            try {
                listTurnings(to);
            } catch (error) {
                say((error as Error).message);
            }
        for (const { prop } of Object.values(to.pieces ?? {}))
            if (!props.includes(prop)) say(`There is no prop ${prop}`);
    }
    if (said.length > 0) return said;
    for (const [name, place] of Object.entries(places)) {
        const weights = applyWeights(readWeights(rooms, place.rooms), name, changes);
        const choices = buildChoices({ rooms, choices: place.rooms }, next, weights);
        for (const missing of listMissingRooms(choices, place.layout))
            said.push(`${name}: It would be missing a room. ${missing}`);
    }
    return said;
}

/** A turn as someone would write it, as long as that is exactly the same. */
function writeTurn(turn: NonNullable<RoomPiece['turn']>): string {
    if (typeof turn === 'string') return `'${turn}'`;
    const written: readonly [number, string][] = [
        [Math.PI / 2, 'Math.PI / 2'],
        [Math.PI, 'Math.PI'],
        [(3 * Math.PI) / 2, '(3 * Math.PI) / 2'],
        [-Math.PI / 2, '-Math.PI / 2'],
        [-Math.PI, '-Math.PI'],
    ];
    return written.find(([value]) => value === turn)?.[1] ?? `${turn}`;
}

const writePiece = ({ prop, fills, turn, scale, ground, perPlayer }: RoomPiece): string =>
    [
        `{ prop: ${JSON.stringify(prop)}, fills: '${fills}'`,
        turn !== undefined && `, turn: ${writeTurn(turn)}`,
        scale !== undefined && `, scale: ${scale}`,
        ground !== undefined && `, ground: '${ground}'`,
        perPlayer !== undefined && `, perPlayer: ${JSON.stringify(perPlayer)}`,
        ' }',
    ]
        .filter(Boolean)
        .join('');

function writePlan({ turns, plan, pieces = {} }: RoomPlan): string {
    const letters = Object.entries(pieces).map(
        ([letter, piece]) => `${letter}: ${writePiece(piece)},\n`,
    );
    return [
        `{\nturns: '${turns}',\nplan: [\n`,
        ...plan.map((line) => `${JSON.stringify(line)},\n`),
        '],\n',
        letters.length > 0 && `pieces: {\n${letters.join('')}},\n`,
        '}',
    ]
        .filter(Boolean)
        .join('');
}

interface Splice {
    from: number;
    to: number;
    text: string;
}

const splice = (source: string, edits: readonly Splice[]): string =>
    // From the end, so that the places before stay where they are.
    [...edits]
        .sort((a, b) => b.from - a.from)
        .reduce(
            (text, { from, to, text: put }) => text.slice(0, from) + put + text.slice(to),
            source,
        );

const parse = (path: string, text: string) =>
    ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);

/** What is at the top of a file by this name, without what says its type. */
function findValue(file: ts.SourceFile, name: string): ts.Expression {
    for (const statement of file.statements) {
        if (!ts.isVariableStatement(statement)) continue;
        for (const { name: own, initializer } of statement.declarationList.declarations) {
            if (!initializer || own.getText() !== name) continue;
            let value = initializer;
            while (ts.isAsExpression(value) || ts.isSatisfiesExpression(value))
                value = value.expression;
            return value;
        }
    }
    throw new Error(`${file.fileName} has no ${name}`);
}

const findPart = (value: ts.Expression, name: string): ts.Expression | undefined =>
    ts.isObjectLiteralExpression(value)
        ? value.properties
              .filter(ts.isPropertyAssignment)
              .find((property) => property.name.getText() === name)?.initializer
        : undefined;

/** A room that is there gets another plan, and keeps all else that its file says. */
function redrawRoom(text: string, { room, to }: RoomEdit): string {
    const path = getRoomPath(room);
    const call = findValue(parse(path, text), room);
    const [plan] = ts.isCallExpression(call) ? call.arguments : [];
    if (!plan) throw new Error(`${path} doesn’t define its room as others do`);
    return splice(text, [{ from: plan.getStart(), to: plan.getEnd(), text: writePlan(to) }]);
}

const writeNewRoom = ({ room, to }: RoomEdit): string =>
    [
        `import { defineRoom } from '../defineRoom.ts';\n\n`,
        `/** ${getRoomTitle(room)}, from the rift workshop. */\n`,
        `export const ${room} = defineRoom(${writePlan(to)});\n`,
    ].join('');

/** Adds rooms to the list of all of them, which is in the order of their names. */
function listNewRooms(text: string, added: readonly string[]): string {
    const file = parse(ALL_ROOMS, text);
    const list = findValue(file, 'rooms');
    if (!ts.isObjectLiteralExpression(list)) throw new Error(`${ALL_ROOMS} has no list`);
    const names = [...list.properties.map((one) => one.getText()), ...added];
    const isRoomImport = (statement: ts.Statement): statement is ts.ImportDeclaration =>
        ts.isImportDeclaration(statement) &&
        statement.moduleSpecifier.getText().includes('./rooms/');
    const imports = file.statements.filter(isRoomImport);
    const lines = [
        ...imports.map((one) => one.getText()),
        ...added.map((name) => `import { ${name} } from './rooms/${name}.ts';`),
    ];
    const [first, last] = [imports[0], imports.at(-1)];
    return splice(text, [
        {
            from: first?.getStart() ?? 0,
            to: last?.getEnd() ?? 0,
            text: `${lines.sort().join('\n')}${last ? '' : '\n'}`,
        },
        {
            from: list.getStart(),
            to: list.getEnd(),
            text: `{\n${names
                .sort()
                .map((name) => `${name},\n`)
                .join('')}}`,
        },
    ]);
}

/** Changes how likely rooms are in a place, puts new ones after the others, and takes some out. */
function changePlace(text: string, place: string, edits: readonly WeightEdit[]): string {
    const path = getPlacePath(place);
    const list = findPart(findValue(parse(path, text), place), 'rooms');
    if (!list || !ts.isArrayLiteralExpression(list))
        throw new Error(`${path} has no list of rooms`);
    const drawn = list.elements.flatMap((element) => {
        const room = findPart(element, 'drawn');
        const weight = findPart(element, 'weight');
        return room && weight ? [{ element, weight, name: room.getText() }] : [];
    });
    const end = drawn.at(-1)?.element.getEnd();
    const splices = edits.flatMap(({ room, to }): Splice[] => {
        const own = drawn.find(({ name }) => name === `rooms.${room}`);
        if (to === null) {
            if (!own) return [];
            const { element } = own;
            const comma = text.slice(element.getEnd()).match(/^\s*,/)?.[0].length ?? 0;
            return [{ from: element.getFullStart(), to: element.getEnd() + comma, text: '' }];
        }
        if (own) return [{ from: own.weight.getStart(), to: own.weight.getEnd(), text: `${to}` }];
        return [];
    });
    const isThere = (room: string) => drawn.some(({ name }) => name === `rooms.${room}`);
    const added = edits
        .filter(({ room, to }) => to !== null && !isThere(room))
        .map(({ room, to }) => `{ drawn: rooms.${room}, weight: ${to} },\n`)
        .join('');
    // Before the first that isn't drawn, or the end of the list.
    const next = list.elements.find((element) => end === undefined || element.getStart() > end);
    const at = next?.getStart() ?? list.getEnd() - 1;
    // The last one may have no comma after it, if they are all in one line.
    const isLastGone = edits.some(
        ({ room, to }) => to === null && drawn.at(-1)?.name === `rooms.${room}`,
    );
    const isOpen =
        next === undefined && end !== undefined && !isLastGone && !list.elements.hasTrailingComma;
    if (added) splices.push({ from: at, to: at, text: `${isOpen ? ',' : ''}${added}` });
    return splice(text, splices);
}

/** The files that change, by their paths from the root. Throws with everything that is in the way, if anything is. */
export async function planRoomFiles(
    changes: readonly RoomChange[],
    source: RoomSource,
): Promise<Map<string, string>> {
    const obstacles = listObstacles(changes, source);
    if (obstacles.length > 0) throw new Error(obstacles.join('\n'));
    const { rooms, read } = source;
    const files = new Map<string, string>();
    const edits = changes.filter((change) => change.type === 'room');
    const added = edits.filter(({ room }) => !Object.hasOwn(rooms, room));
    for (const edit of edits) {
        const { room, to } = edit;
        const now = Object.hasOwn(rooms, room) ? rooms[room] : undefined;
        if (!now) files.set(getRoomPath(room), writeNewRoom(edit));
        else if (!isSameRoom(now, to))
            files.set(getRoomPath(room), redrawRoom(read(getRoomPath(room)), edit));
    }
    if (added.length > 0)
        files.set(
            ALL_ROOMS,
            listNewRooms(
                read(ALL_ROOMS),
                added.map(({ room }) => room),
            ),
        );
    const weights = changes.filter((change) => change.type === 'weight');
    for (const [place, some] of Map.groupBy(weights, (change) => change.place))
        files.set(getPlacePath(place), changePlace(read(getPlacePath(place)), place, some));
    for (const [path, text] of files) {
        const options = await resolveConfig(path);
        files.set(path, await format(text, { ...options, filepath: path }));
    }
    return new Map([...files].filter(([path, text]) => isAnother(path, text, source)));
}

/** Whether a file isn't as it is already. */
function isAnother(path: string, text: string, { rooms, read }: RoomSource): boolean {
    const isNew = path !== ALL_ROOMS && !path.startsWith('src/content/places/');
    const isThere = !isNew || Object.keys(rooms).some((room) => getRoomPath(room) === path);
    return !isThere || read(path) !== text;
}
