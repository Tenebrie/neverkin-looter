import type {
    SavedAffix,
    SavedCharacter,
    SavedCollection,
    SavedDrop,
    SavedGarment,
    SavedItem,
    SavedRecipe,
    SavedWorld,
} from '../sim/savedGame.ts';
import { DROP_PARTS, getExtra, ITEM_PARTS } from '../sim/savedGame.ts';
import type { AffixState } from '../sim/items.ts';
import { GENDERS } from '../sim/world.ts';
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
    /** Anything else at the top level, which this version doesn't know. */
    extra?: JsonRecord;
}

export interface ReadSave {
    data: SaveData;
    /** The format it was written in. */
    from: number;
}

/**
 * Why a save can't be used: it makes no sense, it went through migrations that this version doesn't
 * have, or one of those that it still needed failed.
 */
export class SaveError extends Error {
    readonly reason: 'broken' | 'unknown' | 'migration';
    constructor(reason: SaveError['reason'], message: string) {
        super(message);
        this.reason = reason;
    }
}

export const isRecord = (value: unknown): value is JsonRecord =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** Brings a save up to the current format, through every migration that it hasn't been through. */
function upgrade(save: JsonRecord, missing: readonly Migration[]): JsonRecord {
    let upgraded = save;
    for (const migration of missing) {
        try {
            upgraded = migration.migrate(upgraded);
            if (!isRecord(upgraded)) throw new Error('Nothing came out');
        } catch (error) {
            const why = error instanceof Error ? error.message : String(error);
            throw new SaveError('migration', `Its migration ${migration.name} failed: ${why}`);
        }
    }
    return upgraded;
}

/** The parts at the top level. */
const SAVE_PARTS = { migrations: true, world: true, players: true, leftOver: true } as const;

export function readSave(text: string, migrations: readonly Migration[]): ReadSave {
    let save: Json;
    try {
        save = JSON.parse(text) as Json;
    } catch {
        throw new SaveError('broken', 'It is not JSON');
    }
    if (!isRecord(save)) throw new SaveError('broken', 'It is not a save');
    const { migrations: done } = save;
    if (!isList(done, (name) => typeof name === 'string'))
        throw new SaveError('broken', "It doesn't say which migrations it went through");
    const unknown = done.find((name, index) => name !== migrations[index]?.name);
    if (unknown !== undefined)
        throw new SaveError(
            'unknown',
            `It is from another version of the game, with a migration that this one doesn't have there: ${unknown}`,
        );
    const missing = migrations.slice(done.length);
    const upgraded = upgrade(save, missing);
    const { world, players, leftOver = [] } = upgraded;
    if (!isRecord(world) || !Array.isArray(players))
        throw new SaveError(
            missing.length > 0 ? 'migration' : 'broken',
            missing.length > 0
                ? 'Its migrations left no world or no players'
                : 'It lacks a world or players',
        );
    const extra = getExtra(upgraded, SAVE_PARTS) as JsonRecord;
    return {
        data: { world, players, leftOver: [leftOver].flat(), extra },
        from: getFormat(done),
    };
}

export function writeSave(
    { world, players, leftOver, extra }: SaveData,
    migrations: readonly Migration[],
): string {
    const done = migrations.map(({ name }) => name);
    return `${JSON.stringify({ migrations: done, world, players, leftOver, ...extra }, null, 2)}\n`;
}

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

/**
 * An item, or undefined if it can't be understood. A place that makes no sense is left out. Parts that
 * this version doesn't know stay on it.
 */
export function readItem(value: unknown): SavedItem | undefined {
    if (!isRecord(value)) return undefined;
    const { kind, level, affixes, name, count, state, worn, bag } = value;
    if (!isName(kind)) return undefined;
    if (level !== undefined && !(typeof level === 'number' && Number.isFinite(level) && level >= 1))
        return undefined;
    if (affixes !== undefined && !isList(affixes, isAffix)) return undefined;
    if (name !== undefined && typeof name !== 'string') return undefined;
    if (count !== undefined && !(Number.isInteger(count) && (count as number) > 1))
        return undefined;
    if (state !== undefined && !isState(state)) return undefined;
    const spot = isRecord(bag) ? [bag.x, bag.y, bag.turns] : [];
    const [x, y, turns] = spot.filter((part) => typeof part === 'number');
    return {
        ...getExtra(value, ITEM_PARTS),
        kind,
        ...(level !== undefined && { level }),
        ...(affixes && { affixes }),
        ...(name !== undefined && { name }),
        ...(count !== undefined && { count: count as number }),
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
    return {
        ...getExtra(value, DROP_PARTS),
        item,
        x,
        y,
        ...(unidentified === true && { unidentified }),
    };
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

/** What is in a player's locker, and what of it makes no sense. */
export const readLocker = (values: readonly Json[]) => sortOut(values, readItem);

/** What shopkeepers wear for a player, and what of it makes no sense. */
export const readClothes = (values: readonly Json[]) =>
    sortOut(values, (value): SavedGarment | undefined => {
        if (!isRecord(value) || !isName(value.shop)) return undefined;
        const { shop, ...rest } = value;
        const item = readItem(rest);
        return item && { shop, ...item };
    });

/** What a player has handed in, or undefined if it can't be understood. */
export function readCollection(value: unknown): SavedCollection | undefined {
    if (!isRecord(value)) return undefined;
    const { kinds, rewarded } = value;
    if (!isList(kinds, isName) || !isList(rewarded, isName)) return undefined;
    return { kinds: [...new Set(kinds)], rewarded: [...new Set(rewarded)] };
}

/** Whether this can be how much scrap a player has. */
export const isScrap = (value: unknown): value is number =>
    Number.isSafeInteger(value) && Number(value) >= 0;

const isRecipeAffix = (value: unknown): value is { id: string } | { family: string } =>
    isRecord(value) && (isName(value.id) || isName(value.family));

const isRecipe = (value: unknown): value is SavedRecipe & JsonRecord =>
    isRecord(value) &&
    isName(value.kind) &&
    (value.affixes === undefined || isList(value.affixes, isRecipeAffix));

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
    const { id, name, class: kind, body, gender, experience, skills, items } = value;
    const { lootQueue = [] } = value;
    const isQueue = isList(lootQueue, isRecipe);
    const { read, unread } = sortOut(Array.isArray(items) ? items : [], readItem);
    const isRight =
        typeof experience === 'number' && Number.isFinite(experience) && experience >= 0;
    const known = GENDERS.find((one) => one === gender);
    const areSkills =
        isRecord(skills) && Object.entries(skills).every((entry) => entry.every(isName));
    const isNamed = typeof name === 'string' && name.trim() !== '';
    const odd = {
        ...(!isRight && { experience: experience ?? null }),
        ...(name !== undefined && !isNamed && { name }),
        ...(body !== undefined && !isName(body) && { body }),
        ...(gender !== undefined && !known && { gender }),
        ...(skills !== undefined && !areSkills && { skills }),
        ...(!isQueue && { lootQueue }),
    };
    return {
        character: {
            id: isName(id) ? id : '',
            ...(isNamed && { name }),
            class: isName(kind) ? kind : '',
            ...(isName(body) && { body }),
            ...(known && { gender: known }),
            experience: isRight ? experience : 0,
            ...(areSkills && { skills: skills as Record<string, string> }),
            items: read,
            lootQueue: isQueue ? lootQueue : [],
        },
        unread,
        leftOver: Object.keys(odd).length > 0 ? [{ class: kind ?? null, ...odd }] : [],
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
