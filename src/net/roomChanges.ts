import type { Cell, RoomPiece, RoomPlan, Turns } from '../sim/roomPlan.ts';
import { TURNS } from '../sim/roomPlan.ts';
import type { Vec2 } from '../sim/world.ts';
import {
    isCount,
    isName,
    isNumber,
    isRecord,
    isText,
    parseRequest,
    toAll,
} from './messageChecks.ts';
import type { PageReport } from './pageReport.ts';
import { toPageReport } from './pageReport.ts';
import { toWords } from './workshopChangeText.ts';

// What the rift workshop asks for, see `src/riftWorkshop`: changes to rooms, as data, and what its own game shows. The
// server keeps the changes for whoever changes the code.

export type RoomChange =
    /** How a room is drawn. `from` is null for a new one. */
    | {
          type: 'room';
          room: string;
          from: RoomPlan | null;
          to: RoomPlan;
          /** Where it lies on the drawing area, which only matters to the page. */
          at?: Cell;
      }
    /** How likely a room is in a place, or null where that doesn't have it. */
    | { type: 'weight'; place: string; room: string; from: number | null; to: number | null };

/** A change in the draft, and the folder that it was sent in, once it was. */
export interface RoomDraftEntry {
    change: RoomChange;
    sentIn?: string;
}

export type RoomRequest =
    | { type: 'hello'; id: number }
    | { type: 'send'; id: number; note: string; changes: readonly RoomChange[] }
    | ({ type: 'report'; id: number } & PageReport<RoomDraftEntry>);

/** What the server answers, by what was asked. */
export interface RoomAnswers {
    /** What is played, as in `TerminalAccess.game`. Another one has other rooms, so the draft is forgotten. */
    hello: { game: string | null };
    /** The folder they are kept in, or null if they couldn't be kept. */
    send: { name: string | null };
    report: { name: string | null };
}

/** Where the server takes these requests, beside those of players. */
export const RIFTS_PATH = '/rifts';
/** Where the page says what its own game shows, for as long as it is open. */
export const ROOM_CONTROL_PATH = '/rifts/control';
/** Where that game is played. Both have the page's id as `ROOM_GAME_PARAM`. */
export const ROOM_GAME_PATH = '/rifts/game';
export const ROOM_GAME_PARAM = 'room';

/** How many cells the side of the drawing area has. */
export const DRAWING_SPACE = 26;

/** A room to walk in, and who walks there. */
export interface ShownRoom {
    place: string;
    plan: RoomPlan;
    /** Where it lies on the drawing area. */
    at: Cell;
    class: string;
    /** Of the player. */
    level: number;
    riftLevel: number;
}

/** What the page tells its game. */
export type RoomControl =
    | { type: 'show'; shown: ShownRoom }
    /** Back to the entrance, with other monsters. */
    | { type: 'walk' }
    /** Puts the player there, on the drawing area in cells, with fractions. Where nobody can stand, it does nothing. */
    | { type: 'teleport'; position: Vec2 }
    | { type: 'wake' }
    | { type: 'sleep' };

/** What the game tells the page. */
export interface RoomGameState {
    areAwake: boolean;
    /** Null while nobody walks there. */
    character: ShownCharacter | null;
}

/** Where a character is on the drawing area, in cells, with fractions. */
export interface ShownCharacter extends Vec2 {
    /** Which way they look, in radians: 0 is to the right, and a quarter turn down. */
    facing: number;
}

const MAX_CHANGES = 1000;
/** How many props a piece has for players at most, see `RoomPiece.perPlayer`. */
const MOST_ADDED = 8;

/** What code can't name something by itself, or what `allRooms.ts` calls something else. */
const TAKEN_NAMES = new Set(
    (
        'arguments await break case catch class const continue debugger default delete do else enum eval export ' +
        'extends false finally for function if implements import in instanceof interface let new null package ' +
        'private protected public return rooms static super switch this throw true try typeof undefined var void ' +
        'while with yield'
    ).split(' '),
);

/** Whether a room can be called this in the code, and its file too. */
export const isRoomName = (value: unknown): value is string =>
    isName(value) && /^[a-z][a-zA-Z0-9]*$/.test(value) && !TAKEN_NAMES.has(value);

/** The name in the code for what someone calls a room, or undefined if nothing is left of it. */
export function toRoomName(typed: string): string | undefined {
    const words = typed
        .normalize('NFD')
        .replace(/[\u0300-\u036f'’]/g, '')
        .match(/[a-zA-Z0-9]+/g);
    if (!words) return undefined;
    const joined = words
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join('')
        .replace(/^[0-9]+/, '');
    const name = joined.charAt(0).toLowerCase() + joined.slice(1);
    return [name, `${name}Room`].find(isRoomName);
}

/** What a room is called, such as `Dry dock`. */
export function getRoomTitle(room: string): string {
    const words = toWords(room.replace(/([a-z])([0-9])/g, '$1 $2'));
    return words.charAt(0).toUpperCase() + words.slice(1);
}

const toPiece = (value: unknown): RoomPiece | undefined => {
    if (!isRecord(value) || !isName(value.prop)) return undefined;
    const { prop, fills, turn, scale, ground, perPlayer } = value;
    if (fills !== 'block' && fills !== 'cell' && fills !== 'spot') return undefined;
    if (turn !== undefined && turn !== 'mixed' && turn !== 'end' && !isNumber(turn))
        return undefined;
    if (scale !== undefined && !(isNumber(scale) && scale > 0)) return undefined;
    if (ground !== undefined && (ground !== 'water' || fills === 'spot')) return undefined;
    const added =
        perPlayer === undefined
            ? undefined
            : toAll(perPlayer, MOST_ADDED, (one) => (isName(one) ? one : undefined));
    if (perPlayer !== undefined && !added) return undefined;
    const rest: Pick<RoomPiece, 'prop' | 'turn' | 'scale' | 'perPlayer'> = {
        prop,
        ...(turn !== undefined && { turn }),
        ...(scale !== undefined && { scale }),
        ...(added && { perPlayer: added }),
    };
    return fills === 'spot'
        ? { ...rest, fills }
        : { ...rest, fills, ...(ground !== undefined && { ground }) };
};

/** A copy with nothing but what belongs in it, or undefined for anything malformed. It may still be drawn wrong. */
export function toRoomPlan(value: unknown): RoomPlan | undefined {
    if (!isRecord(value)) return undefined;
    const turns = TURNS.find((one) => one === value.turns);
    const plan = toAll(value.plan, DRAWING_SPACE, (line) =>
        typeof line === 'string' && line.length <= DRAWING_SPACE && /^[ -~]*$/.test(line)
            ? line
            : undefined,
    );
    if (!turns || !plan) return undefined;
    if (value.pieces === undefined) return { turns, plan };
    if (!isRecord(value.pieces)) return undefined;
    const pieces: Record<string, RoomPiece> = {};
    for (const [letter, one] of Object.entries(value.pieces)) {
        const piece = toPiece(one);
        if (!piece || !/^[A-Z]$/.test(letter)) return undefined;
        pieces[letter] = piece;
    }
    return { turns, plan, pieces };
}

const toCell = (value: unknown): Cell | undefined => {
    if (!isRecord(value)) return undefined;
    const { column, row } = value;
    const isInside = (at: unknown): at is number => isCount(at) && at < DRAWING_SPACE;
    return isInside(column) && isInside(row) ? { column, row } : undefined;
};

const isWeight = (value: unknown): value is number | null =>
    value === null || (isNumber(value) && value > 0);

/** A copy with nothing but what belongs in it, or undefined for anything malformed. */
export function toRoomChange(value: unknown): RoomChange | undefined {
    if (!isRecord(value) || !isRoomName(value.room)) return undefined;
    const { type, room } = value;
    if (type === 'weight' && isName(value.place)) {
        const { place, from, to } = value;
        return isWeight(from) && isWeight(to) ? { type, place, room, from, to } : undefined;
    }
    if (type !== 'room') return undefined;
    const from = value.from === null ? null : toRoomPlan(value.from);
    const to = toRoomPlan(value.to);
    const at = value.at === undefined ? undefined : toCell(value.at);
    if (from === undefined || !to || (value.at !== undefined && !at)) return undefined;
    return { type, room, from, to, ...(at && { at }) };
}

function toDraftEntry(value: unknown): RoomDraftEntry | undefined {
    if (!isRecord(value)) return undefined;
    const change = toRoomChange(value.change);
    const { sentIn } = value;
    if (!change || (sentIn !== undefined && !isText(sentIn))) return undefined;
    return { change, ...(sentIn !== undefined && { sentIn }) };
}

/** Returns undefined for anything malformed, as anyone could send it. */
export function parseRoomRequest(data: unknown): RoomRequest | undefined {
    const request = parseRequest(data);
    if (!request) return undefined;
    const { type, id, note } = request;
    if (type === 'hello') return { type, id };
    if (type === 'report') {
        const report = toPageReport(request, toDraftEntry);
        return report && { type, id, ...report };
    }
    if (type !== 'send' || !isText(note)) return undefined;
    // All or nothing, as what is left out would never be missed.
    const changes = toAll(request.changes, MAX_CHANGES, toRoomChange);
    return changes && changes.length > 0 ? { type, id, note, changes } : undefined;
}

const isLevel = (value: unknown): value is number => isCount(value) && value >= 1;

function toShownRoom(value: unknown): ShownRoom | undefined {
    if (!isRecord(value)) return undefined;
    const { place, class: kind, level, riftLevel } = value;
    const [plan, at] = [toRoomPlan(value.plan), toCell(value.at)];
    if (!plan || !at || !isName(place) || !isName(kind)) return undefined;
    return isLevel(level) && isLevel(riftLevel)
        ? { place, plan, at, class: kind, level, riftLevel }
        : undefined;
}

/** Returns undefined for anything malformed, as anyone could send it. */
export function parseRoomControl(data: unknown): RoomControl | undefined {
    if (typeof data !== 'string') return undefined;
    let value: unknown;
    try {
        value = JSON.parse(data);
    } catch {
        return undefined;
    }
    if (!isRecord(value)) return undefined;
    const { type } = value;
    if (type === 'walk' || type === 'wake' || type === 'sleep') return { type };
    if (type === 'teleport') {
        if (!isRecord(value.position)) return undefined;
        const { x, y } = value.position;
        return isNumber(x) && isNumber(y) ? { type, position: { x, y } } : undefined;
    }
    if (type !== 'show') return undefined;
    const shown = toShownRoom(value.shown);
    return shown && { type, shown };
}

const TURN_TEXTS: Readonly<Record<Turns, string>> = {
    any: 'may be turned',
    half: 'may be mirrored and turned upside down',
    mirrored: 'may only be mirrored',
    fixed: 'may not be turned',
};

export const describeTurns = (turns: Turns): string => TURN_TEXTS[turns];

/** What a change asks for, in a few words. */
export function describeRoomChange(change: RoomChange): string {
    if (change.type === 'weight') {
        const { from, to } = change;
        if (from === null) return `Comes into the place, with weight ${to}`;
        return to === null ? 'Taken out of the place' : `Weight ${from} → ${to}`;
    }
    const { from, to } = change;
    if (!from) return `New, ${describeTurns(to.turns)}`;
    const isRedrawn =
        JSON.stringify([from.plan, from.pieces]) !== JSON.stringify([to.plan, to.pieces]);
    return [
        isRedrawn && 'Drawn anew',
        from.turns !== to.turns && `${isRedrawn ? 'now ' : 'Now '}${describeTurns(to.turns)}`,
    ]
        .filter(Boolean)
        .join(', ');
}
