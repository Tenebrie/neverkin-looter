import type {
    SavedAffix,
    SavedCharacter,
    SavedDrop,
    SavedItem,
    SavedWorld,
} from '../sim/savedGame.ts';
import type { AffixState } from '../sim/items.ts';
import type { Json, JsonRecord, Migration } from './migrations/allMigrations.ts';
import { getFormat } from './migrations/allMigrations.ts';

// Reads saves as data from outside: every part is checked before it is used. What can't be understood
// is told apart from the rest, so that it can stay in the file.

/** A save in the current format, of which only the outermost parts are known to be right. */
export interface SaveData {
    world: JsonRecord;
    players: Json[];
    /** What a migration had no place for, and other things that can't be used. Only ever added to. */
    leftOver: Json[];
}

export interface ReadSave {
    data: SaveData;
    /** The format it was written in. */
    from: number;
}

/** Why a save can't be used: it makes no sense, is from a later version, or couldn't be upgraded. */
export class SaveError extends Error {
    readonly reason: 'broken' | 'newer' | 'migration';
    constructor(reason: SaveError['reason'], message: string) {
        super(message);
        this.reason = reason;
    }
}

export const isRecord = (value: unknown): value is JsonRecord =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** Brings a save up to the current format, through every migration after its own. */
function upgrade(save: JsonRecord, from: number, migrations: readonly Migration[]): JsonRecord {
    let upgraded = save;
    for (const migration of migrations.slice(from - 1)) {
        try {
            upgraded = migration.migrate(upgraded);
            if (!isRecord(upgraded)) throw new Error('Nothing came out');
        } catch (error) {
            const why = error instanceof Error ? error.message : String(error);
            const step = `${migration.from} to ${migration.from + 1}`;
            throw new SaveError('migration', `Its upgrade from format ${step} failed: ${why}`);
        }
    }
    return upgraded;
}

export function readSave(text: string, migrations: readonly Migration[]): ReadSave {
    let save: Json;
    try {
        save = JSON.parse(text) as Json;
    } catch {
        throw new SaveError('broken', 'It is not JSON');
    }
    if (!isRecord(save)) throw new SaveError('broken', 'It is not a save');
    const { format: from } = save;
    if (typeof from !== 'number' || !Number.isInteger(from) || from < 1)
        throw new SaveError('broken', 'It has no format');
    const current = getFormat(migrations);
    if (from > current)
        throw new SaveError(
            'newer',
            `It is from a newer version of the game: format ${from}, and this one knows ${current}`,
        );
    const upgraded = upgrade(save, from, migrations);
    const { world, players, leftOver = [] } = upgraded;
    if (!isRecord(world) || !Array.isArray(players))
        throw new SaveError(
            from < current ? 'migration' : 'broken',
            from < current
                ? 'Its upgrade left no world or no players'
                : 'It lacks a world or players',
        );
    return { data: { world, players, leftOver: [leftOver].flat() }, from };
}

export const writeSave = (
    { world, players, leftOver }: SaveData,
    migrations: readonly Migration[],
): string =>
    `${JSON.stringify({ format: getFormat(migrations), world, players, leftOver }, null, 2)}\n`;

/** Text that names something. Never one that every object has anyway, such as `constructor`. */
const isName = (value: unknown): value is string =>
    typeof value === 'string' && value !== '' && !(value in {});

const isList = <Entry>(
    value: unknown,
    isEntry: (entry: unknown) => entry is Entry,
): value is Entry[] => Array.isArray(value) && value.every(isEntry);

const isAffix = (value: unknown): value is SavedAffix & JsonRecord =>
    isRecord(value) && isName(value.id) && Number.isFinite(value.value);

const isState = (value: unknown): value is Record<string, AffixState> =>
    isRecord(value) && Object.entries(value).every(([id, its]) => isName(id) && isRecord(its));

/** An item, or undefined if it can't be understood. A place that makes no sense is left out. */
export function readItem(value: unknown): SavedItem | undefined {
    if (!isRecord(value)) return undefined;
    const { kind, level, affixes, name, state, worn, bag } = value;
    if (!isName(kind)) return undefined;
    if (level !== undefined && !(typeof level === 'number' && Number.isFinite(level) && level >= 1))
        return undefined;
    if (affixes !== undefined && !isList(affixes, isAffix)) return undefined;
    if (name !== undefined && typeof name !== 'string') return undefined;
    if (state !== undefined && !isState(state)) return undefined;
    const spot = isRecord(bag) ? [bag.x, bag.y, bag.turns] : [];
    const [x, y, turns] = spot.filter((part) => typeof part === 'number');
    return {
        kind,
        ...(level !== undefined && { level }),
        ...(affixes && {
            affixes: affixes.map(({ id, value: rolled }) => ({ id, value: rolled })),
        }),
        ...(name !== undefined && { name }),
        ...(state && { state }),
        ...(isList(worn, isName) && worn.length > 0 && { worn }),
        ...(x !== undefined && y !== undefined && turns !== undefined && { bag: { x, y, turns } }),
    };
}

function readDrop(value: unknown): SavedDrop | undefined {
    if (!isRecord(value)) return undefined;
    const { x, y, unidentified } = value;
    const item = readItem(value.item);
    if (!item || typeof x !== 'number' || typeof y !== 'number') return undefined;
    return { item, x, y, ...(unidentified === true && { unidentified }) };
}

/** Those that can be understood, and the others. */
function sortOut<Read>(
    values: readonly Json[],
    read: (value: unknown) => Read | undefined,
): { read: Read[]; unread: Json[] } {
    const known: Read[] = [];
    const unread: Json[] = [];
    for (const value of values) {
        const found = read(value);
        if (found === undefined) unread.push(value);
        else known.push(found);
    }
    return { read: known, unread };
}

/** The class of a character, or undefined if it can't be understood as one. */
export const readClass = (value: Json | undefined): string | undefined =>
    isRecord(value) && isName(value.class) && Array.isArray(value.items) ? value.class : undefined;

/**
 * A character that `readClass` understood. `unread` are its items that make no sense, and `leftOver`
 * other parts, in place of which it has the usual ones.
 */
export function readCharacter(value: JsonRecord): {
    character: SavedCharacter;
    unread: Json[];
    leftOver: Json[];
} {
    const { class: kind, experience, items } = value;
    const { read, unread } = sortOut(Array.isArray(items) ? items : [], readItem);
    const isRight =
        typeof experience === 'number' && Number.isFinite(experience) && experience >= 0;
    return {
        character: {
            class: isName(kind) ? kind : '',
            experience: isRight ? experience : 0,
            items: read,
        },
        unread,
        leftOver: isRight ? [] : [{ class: kind ?? null, experience: experience ?? null }],
    };
}

/** The same for the world, of which `unread` are the items on the ground that make no sense. */
export function readWorld({ openRiftLevel, discovered, drops }: JsonRecord): {
    world: SavedWorld;
    unread: Json[];
    leftOver: Json[];
} {
    const { read, unread } = sortOut(Array.isArray(drops) ? drops : [], readDrop);
    const isRight = Number.isInteger(openRiftLevel) && Number(openRiftLevel) >= 1;
    const isKnown = isList(discovered, isName);
    const odd = {
        ...(!isRight && { openRiftLevel: openRiftLevel ?? null }),
        ...(!isKnown && { discovered: discovered ?? null }),
        ...(!Array.isArray(drops) && { drops: drops ?? null }),
    };
    return {
        world: {
            openRiftLevel: isRight ? Number(openRiftLevel) : 1,
            discovered: Array.isArray(discovered) ? discovered.filter(isName) : [],
            drops: read,
        },
        unread,
        leftOver: Object.keys(odd).length > 0 ? [odd] : [],
    };
}
