import type { Kept } from './actorFields.ts';
import { findWornEffect, isTransient } from './affixes.ts';
import type { Content } from './content.ts';
import { getActorDef, listPlayerKinds } from './content.ts';
import { isInside } from './dungeon.ts';
import type { BagItem, BagSpot, Inventory, Storage } from './inventory.ts';
import {
    addToBag,
    EMPTY_INVENTORY,
    findInTheWay,
    findRoom,
    getSlotsFor,
    getWornItems,
} from './inventory.ts';
import type { AffixState, BodyDef, Item, PlainValue, RolledAffix } from './items.ts';
import type { ActorIdentity, Gender, World } from './world.ts';
import type { Account } from './accounts.ts';
import type { KeptClothes } from './merchantClothes.ts';
import { keepClothes, pickClothes } from './merchantClothes.ts';

// What is worth saving of a game, as facts in types of their own, which are what the file holds.
// They stay as they are when the types of the running game change: only the conversions here do.
// Changing the types here changes the format of the file, which needs a migration, see
// `src/server/migrations/allMigrations.ts`.

export interface SavedAffix {
    id: string;
    value: number;
}

export interface SavedItem {
    kind: string;
    level?: number;
    affixes?: SavedAffix[];
    name?: string;
    /** How many lie on top of each other. One, if missing. */
    count?: number;
    /** What its affixes remember, by affix, except for what they remember only while it is worn. */
    state?: Record<string, AffixState>;
    /** The slots it is worn in. */
    worn?: string[];
    /** Where it lies in the bag, or in the locker. With neither, it goes wherever there is room. */
    bag?: { x: number; y: number; turns: number };
}

/** Something that a shopkeeper wears for a player. */
export interface SavedGarment extends SavedItem {
    shop: string;
}

/** What a player has in the town. Shelves aren't saved: shops have something else after a restart. */
export interface SavedAccount {
    locker: SavedItem[];
    scrap: number;
    clothes: SavedGarment[];
    /** Missing for whoever has handed in nothing yet. */
    collection?: SavedCollection;
}

/** What a player has handed in, see `Collection`. */
export interface SavedCollection {
    kinds: string[];
    rewarded: string[];
}

export interface SavedCharacter {
    /** Tells it from the player's others, whatever it is called. */
    id: string;
    /** What the player called it. One without is called by its class. */
    name?: string;
    class: string;
    /** Missing for those whose class has neither to choose. */
    body?: string;
    gender?: Gender;
    /** In total, which decides the level. */
    experience: number;
    /** What is in each of their slots. As their class lists it, if missing. */
    skills?: Record<string, string>;
    items: SavedItem[];
    /** What is going to drop for them soon. Also what the game doesn't have, which waits there until it does. */
    lootQueue: SavedRecipe[];
}

/** What an item is going to be, see `ItemRecipe`: its kind, and its affixes by their ids or families. */
export interface SavedRecipe {
    kind: string;
    affixes?: ({ id: string } | { family: string })[];
}

/** An item on the ground in the town. */
export interface SavedDrop {
    item: SavedItem;
    x: number;
    y: number;
    /** Nobody could see yet what it is, see `ItemDrop.unidentified`. */
    unidentified?: true;
}

export interface SavedWorld {
    /**
     * One above `World.completedRiftLevel`. It is from when only that one could be opened, and says the same now, so
     * that saves stay as they were.
     */
    openRiftLevel: number;
    /** The kinds of unique that someone has picked up. */
    discovered: string[];
    drops: SavedDrop[];
}

/** The names of the parts of a type. One that is missing here doesn't compile. */
type PartNames<Type> = Readonly<Record<keyof Required<Type>, true>>;
export const ITEM_PARTS: PartNames<SavedItem> = {
    ...{
        kind: true,
        level: true,
        affixes: true,
        name: true,
        count: true,
        state: true,
        worn: true,
        bag: true,
    },
};
export const DROP_PARTS: PartNames<SavedDrop> = {
    item: true,
    x: true,
    y: true,
    unidentified: true,
};
export const WORLD_PARTS: PartNames<SavedWorld> = {
    ...{ openRiftLevel: true, discovered: true, drops: true },
};

/** The parts of saved data that have none of these names, which another version may know. */
export const getExtra = (
    value: object,
    parts: Readonly<Record<string, true>>,
): Record<string, unknown> =>
    Object.fromEntries(Object.entries(value).filter(([name]) => !Object.hasOwn(parts, name)));

/** The same to keep on what is made from it, if there are any. */
function keepExtra(value: object, parts: Readonly<Record<string, true>>) {
    const extra = getExtra(value, parts);
    return Object.keys(extra).length > 0 ? { extra } : {};
}

/** Every part of something, so that one added to its type doesn't compile until it is handled. */
type PartsOf<Type> = { [Part in keyof Required<Type>]: Type[Part] | undefined };

const copy = <Data>(data: Data): Data => JSON.parse(JSON.stringify(data)) as Data;

function recordAffix(affix: RolledAffix): SavedAffix {
    const parts: Required<{ [Part in keyof RolledAffix]: RolledAffix[Part] }> = {
        id: affix.id,
        value: affix.value,
    };
    // Also what this version doesn't know about it.
    return { ...affix, ...parts };
}

function recordItem(content: Content, item: Item): SavedItem {
    const parts: PartsOf<Item> = {
        // Only means something in the world it is in, and it gets another one in the next.
        id: undefined,
        kind: item.kind,
        level: item.level,
        affixes: item.affixes,
        name: item.name,
        count: item.count,
        state: item.state,
        extra: item.extra,
    };
    const { level, affixes, name, count } = parts;
    const lasting = Object.entries(parts.state?.affixes ?? {}).filter(
        ([id]) => !isTransient(content, id),
    );
    return {
        ...parts.extra,
        kind: item.kind,
        ...(level !== undefined && { level }),
        ...(affixes && { affixes: affixes.map(recordAffix) }),
        ...(name !== undefined && { name }),
        ...(count !== undefined && { count }),
        // A copy, as the item's own goes on changing in place.
        ...(lasting.length > 0 && { state: copy(Object.fromEntries(lasting)) }),
    };
}

/** What is worth saving of what lies in a bag or a locker. */
export const recordPlaced = (content: Content, placed: readonly BagItem[]): SavedItem[] =>
    placed.map(({ item, x, y, turns }) => ({
        ...recordItem(content, item),
        bag: { x, y, turns },
    }));

/**
 * What is worth saving of what shopkeepers wear. That includes what can still be bought back, which is
 * theirs for good after a restart, as the shelves are gone then.
 */
export const recordClothes = (
    content: Content,
    account: Pick<Account, 'clothes' | 'shelves'>,
): SavedGarment[] =>
    Object.entries(keepClothes(content, account)).flatMap(([shop, items]) =>
        items.map((item) => ({ shop, ...recordItem(content, item) })),
    );

/** What is saved of a player, who may be here or have left. */
type Recorded = Kept<'restart'>;

/** What is worth saving about a player. */
export function recordCharacter(content: Content, player: Recorded): Omit<SavedCharacter, 'id'> {
    const parts: PartsOf<Recorded> = {
        kind: player.kind,
        name: player.name,
        body: player.body,
        gender: player.gender,
        experience: player.experience,
        inventory: player.inventory,
        chosenSkills: player.chosenSkills,
        lootQueue: player.lootQueue,
    };
    const { name, body, gender, experience = 0, inventory = EMPTY_INVENTORY } = parts;
    const { bag, worn, held, dormant }: PartsOf<Inventory> = {
        bag: inventory.bag,
        worn: inventory.worn,
        held: inventory.held,
        dormant: inventory.dormant,
    };
    const slotsOf = ({ id }: Item) =>
        Object.entries(worn ?? {}).flatMap(([slot, other]) => (other.id === id ? [slot] : []));
    return {
        ...(name !== undefined && { name }),
        class: player.kind,
        ...(body !== undefined && { body }),
        ...(gender && { gender }),
        experience,
        ...(parts.chosenSkills && { skills: { ...parts.chosenSkills } }),
        items: [
            ...getWornItems(inventory).map((item) => ({
                ...recordItem(content, item),
                worn: slotsOf(item),
            })),
            // Where it goes once they are themselves again.
            ...Object.entries(dormant ?? {}).map(([slot, item]) => ({
                ...recordItem(content, item),
                worn: [slot],
            })),
            ...recordPlaced(content, bag ?? []),
            ...(held ? [recordItem(content, held)] : []),
        ],
        // Also an empty one, or the last one that wasn't would stay in the file.
        lootQueue: copy(parts.lootQueue ?? []) as SavedRecipe[],
    };
}

/** What is worth saving about the world, apart from the players in it. */
export function recordWorld(content: Content, world: World): SavedWorld {
    const { completedRiftLevel = 0, discovered = [], drops, rift } = world;
    return {
        openRiftLevel: completedRiftLevel + 1,
        discovered: [...discovered],
        // What lies in a rift goes with it.
        drops: drops
            .filter(({ position }) => !rift || !isInside(rift.dungeon, position))
            .map(({ item, position: { x, y }, unidentified, extra }) => ({
                ...extra,
                item: recordItem(content, item),
                ...{ x, y },
                ...(unidentified && { unidentified: true }),
            })),
    };
}

/** Whether the game has this kind of item. One it doesn't have stays in the file. */
export const isKnownItem = (content: Content, { kind }: Pick<SavedItem, 'kind'>): boolean =>
    Object.hasOwn(content.items ?? {}, kind);

/** Whether those of this kind can have this body. Always for a kind that has none to choose. */
export function canHaveBody(content: Content, kind: string, body: string): boolean {
    const { classes = {}, bodies = {} } = content;
    if (!Object.hasOwn(classes, kind)) return true;
    return Object.hasOwn(bodies, body) && classes[kind]?.bodies.includes(body) === true;
}

/** Whether the game has this class, or whatever else players start as, with this body. */
export const isKnownCharacter = (
    content: Content,
    { class: kind, body }: Pick<SavedCharacter, 'class' | 'body'>,
): boolean =>
    listPlayerKinds(content).includes(kind) &&
    (body === undefined || canHaveBody(content, kind, body));

/**
 * What an affix remembered, on top of what it starts from now, for fields that were added since.
 * Fields that hold something else by now start over.
 */
function restoreState(content: Content, id: string, saved: AffixState): AffixState {
    const starts = findWornEffect(content, id)?.state ?? {};
    const isAlike = (value: PlainValue, start: PlainValue | undefined) =>
        start === undefined ||
        start === null ||
        (typeof value === typeof start &&
            value !== null &&
            Array.isArray(value) === Array.isArray(start));
    const fitting = Object.entries(saved).filter(([field, value]) => isAlike(value, starts[field]));
    return copy({ ...starts, ...Object.fromEntries(fitting) });
}

/** A new item with everything that was saved about it. Its kind must be known. */
export function restoreItem(content: Content, saved: SavedItem, id: number): Item {
    const { kind, level, affixes, name, count, state = {} } = saved;
    const remembered = Object.entries(state)
        .filter(([affix]) => !isTransient(content, affix))
        .map(([affix, its]) => [affix, restoreState(content, affix, its)] as const);
    return {
        ...{ id, kind },
        ...(level !== undefined && { level }),
        ...(affixes && { affixes: affixes.map((affix) => ({ ...affix })) }),
        ...(name !== undefined && { name }),
        ...(count !== undefined && { count }),
        ...(remembered.length > 0 && {
            state: { version: 1, affixes: Object.fromEntries(remembered) },
        }),
        ...keepExtra(saved, ITEM_PARTS),
    };
}

/** What was saved about something on the ground that this version doesn't know. */
export const getDropExtra = (saved: SavedDrop) => keepExtra(saved, DROP_PARTS);

/** What was there with something back at its saved place, if that makes sense and is free. */
function putBack(
    content: Content,
    storage: Storage,
    placed: readonly BagItem[],
    item: Item,
    { x, y, turns }: NonNullable<SavedItem['bag']>,
): readonly BagItem[] | undefined {
    if (![x, y].every(Number.isInteger) || ![0, 1, 2, 3].includes(turns)) return undefined;
    const spot = { x, y, turns: turns as BagSpot['turns'] };
    if (findInTheWay(content, storage, placed, item, spot)?.length !== 0) return undefined;
    return [...placed, { item, ...spot }];
}

/**
 * Puts the saved items of a locker where they were, or else where there is room. `waiting` are those that
 * the game doesn't have, and those without any room, which stay in the file.
 */
export function restoreLocker(
    content: Content,
    saved: readonly SavedItem[],
    createId: () => number,
): { placed: readonly BagItem[]; waiting: SavedItem[] } {
    let placed: readonly BagItem[] = [];
    const known = saved.filter((one) => isKnownItem(content, one));
    const waiting = saved.filter((one) => !isKnownItem(content, one));
    const displaced = known.filter((one) => {
        const back =
            one.bag &&
            putBack(content, 'locker', placed, restoreItem(content, one, createId()), one.bag);
        placed = back ?? placed;
        return !back;
    });
    for (const one of displaced) {
        const item = restoreItem(content, one, createId());
        const spot = findRoom(content, 'locker', placed, item);
        if (spot) placed = [...placed, { item, ...spot }];
        else waiting.push(one);
    }
    return { placed, waiting };
}

/**
 * What shopkeepers wear. `waiting` is what they can't: the game has no such shop or item, or no place on
 * the body for it. It stays in the file.
 */
export function restoreClothes(
    content: Content,
    saved: readonly SavedGarment[],
    createId: () => number,
): { clothes: KeptClothes; waiting: SavedGarment[] } {
    const made = saved.flatMap((garment) => {
        const { shop, ...item } = garment;
        const isKnown =
            Object.hasOwn(content.trade?.shops ?? {}, shop) && isKnownItem(content, item);
        return isKnown ? [{ garment, shop, item: restoreItem(content, item, createId()) }] : [];
    });
    const clothes = Object.fromEntries(
        [...new Set(made.map(({ shop }) => shop))].map((shop) => {
            const items = made.filter((one) => one.shop === shop).map(({ item }) => item);
            return [shop, pickClothes(content, shop, items).map(({ item }) => item)];
        }),
    );
    const worn = new Set(
        made
            .filter(({ shop, item }) => clothes[shop]?.includes(item))
            .map(({ garment }) => garment),
    );
    return { clothes, waiting: saved.filter((garment) => !worn.has(garment)) };
}

/** The body that someone was in when they were saved, which what they wore may have turned them into. */
export function getSavedBody(
    content: Content,
    { kind, body, gender }: ActorIdentity,
    saved: readonly SavedItem[],
): BodyDef | undefined {
    const worn = saved
        .filter((one) => one.worn && isKnownItem(content, one))
        .map((one, id) => [id, { id, kind: one.kind }] as const);
    const identity = { kind, ...(body !== undefined && { body }), ...(gender && { gender }) };
    const inventory = { bag: [], worn: Object.fromEntries(worn) };
    return getActorDef(content, { ...identity, inventory }).body;
}

/**
 * Puts saved items where they were. One whose slot or place is gone or taken goes where there is
 * room in the bag, and `left` is what has none. `unknown` are those that the game doesn't have.
 */
export function restoreInventory(
    content: Content,
    body: BodyDef | undefined,
    saved: readonly SavedItem[],
    createId: () => number,
): { inventory: Inventory; left: Item[]; unknown: SavedItem[] } {
    // Whoever can't carry anything in this version of the game may in another.
    if (!body) return { inventory: EMPTY_INVENTORY, left: [], unknown: [...saved] };
    let inventory = EMPTY_INVENTORY;
    const wear = (item: Item, slots: readonly string[]): boolean => {
        for (const name of slots) {
            const filled = getSlotsFor(content, body, inventory, item, name);
            if (!filled || filled.some((slot) => slot.name in inventory.worn)) continue;
            const added = Object.fromEntries(filled.map((slot) => [slot.name, item]));
            inventory = { ...inventory, worn: { ...inventory.worn, ...added } };
            return true;
        }
        return false;
    };
    const put = (item: Item, spot: NonNullable<SavedItem['bag']>): boolean => {
        const bag = putBack(content, 'bag', inventory.bag, item, spot);
        if (bag) inventory = { ...inventory, bag };
        return bag !== undefined;
    };
    // First whatever still fits where it was, so that nothing else takes its place.
    const displaced = saved
        .filter((one) => isKnownItem(content, one))
        .flatMap((one) => {
            const item = restoreItem(content, one, createId());
            const isPlaced = one.worn ? wear(item, one.worn) : one.bag && put(item, one.bag);
            return isPlaced ? [] : [item];
        });
    const left = displaced.filter((item) => {
        const changed = addToBag(content, inventory, item);
        inventory = changed ?? inventory;
        return !changed;
    });
    return { inventory, left, unknown: saved.filter((one) => !isKnownItem(content, one)) };
}
