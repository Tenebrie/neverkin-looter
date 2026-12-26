import { randomUUID } from 'node:crypto';
import type { Content } from '../sim/content.ts';
import type { Account } from '../sim/accounts.ts';
import type {
    SavedAccount,
    SavedCharacter,
    SavedDrop,
    SavedGarment,
    SavedItem,
    SavedWorld,
} from '../sim/savedGame.ts';
import {
    getExtra,
    isKnownCharacter,
    recordCharacter,
    recordClothes,
    recordPlaced,
    recordWorld,
    WORLD_PARTS,
} from '../sim/savedGame.ts';
import type { World } from '../sim/world.ts';
import type { Json, JsonRecord } from './migrations/allMigrations.ts';
import type { SaveData } from './saveFormat.ts';
import {
    isRecord,
    isScrap,
    readCharacter,
    readClass,
    readClothes,
    readCollection,
    readLocker,
    readWorld,
} from './saveFormat.ts';

interface Person {
    /**
     * As they are in the file. Those whose class or body the game doesn't have wait for a version of
     * it that does.
     */
    characters: Json[];
    /** Items of theirs that aren't in the game, but stay in the file, by the character's id. */
    unknown: Map<string, Json[]>;
    /** What is in their locker, as it is in the file. */
    locker: Json[];
    /** The part of it that isn't in the game, but stays in the file. */
    waiting: Json[];
    scrap: number;
    /** What shopkeepers wear for them, and the part of it that isn't in the game, as with the locker. */
    clothes: Json[];
    waitingClothes: Json[];
    /** What they have handed in, if anything, with parts of it that this version doesn't know. */
    collection?: JsonRecord;
    /** What else the file says about the player. */
    extra?: JsonRecord;
}

const createPerson = (characters: Json[] = []): Person => ({
    ...{ characters, unknown: new Map(), locker: [], waiting: [], scrap: 0 },
    ...{ clothes: [], waitingClothes: [] },
});

export type GameRecord = ReturnType<typeof createGameRecord>;

/** A character, if the game has its class and its body. */
function readKnown(content: Content, value: Json): SavedCharacter | undefined {
    if (!isRecord(value) || readClass(value) === undefined) return undefined;
    const { character } = readCharacter(value);
    return isKnownCharacter(content, character) ? character : undefined;
}

/**
 * Gives an id of its own to every character that can be understood but has none, or that of another,
 * as in a file that someone changed by hand.
 */
function identify(characters: Json[], createId: () => string): void {
    const taken = new Set<unknown>();
    for (const [index, one] of characters.entries()) {
        if (!isRecord(one) || readClass(one) === undefined) continue;
        const { id } = readCharacter(one).character;
        if (id === '' || taken.has(id)) characters[index] = { ...one, id: createId() };
        taken.add(id);
    }
}

/** Types of ours as plain data, which they are. */
const toJson = (value: object): JsonRecord => value as JsonRecord;

/**
 * What is saved of a game, in memory: everyone who ever played it, by key, and the world. It starts
 * from a save if there is one, and keeps whatever the game can't use as it was.
 */
export function createGameRecord(
    content: Content,
    data?: SaveData,
    createId: () => string = randomUUID,
) {
    const people = new Map<string, Person>();
    const unreadPlayers: Json[] = [];
    const leftOver: Json[] = [...(data?.leftOver ?? [])];
    for (const player of data?.players ?? []) {
        const isUsable =
            isRecord(player) &&
            typeof player.key === 'string' &&
            Array.isArray(player.characters) &&
            !people.has(player.key);
        if (!isUsable) unreadPlayers.push(player);
        else {
            const characters = [...(player.characters as Json[])];
            const parts = {
                key: true,
                characters: true,
                locker: true,
                scrap: true,
                clothes: true,
                collection: true,
            } as const;
            const extra = toJson(getExtra(player, parts));
            const { locker = [], scrap = 0, clothes = [], collection } = player;
            const isCollection = readCollection(collection) !== undefined;
            if (!Array.isArray(locker)) leftOver.push({ key: player.key as string, locker });
            if (!isScrap(scrap)) leftOver.push({ key: player.key as string, scrap });
            if (!Array.isArray(clothes)) leftOver.push({ key: player.key as string, clothes });
            if (collection !== undefined && !isCollection)
                leftOver.push({ key: player.key as string, collection });
            identify(characters, createId);
            people.set(player.key as string, {
                ...createPerson(characters),
                ...(Array.isArray(locker) && { locker }),
                ...(isScrap(scrap) && { scrap }),
                ...(Array.isArray(clothes) && { clothes }),
                ...(isCollection && { collection: collection as JsonRecord }),
                extra,
            });
        }
    }
    const first = data && readWorld(data.world);
    leftOver.push(...(first?.leftOver ?? []));
    let world: SavedWorld | undefined = first?.world;
    const unreadDrops = first?.unread ?? [];
    const worldExtra = data && toJson(getExtra(data.world, WORLD_PARTS));
    /** Those on the ground that aren't in the game. */
    let unknownDrops: SavedDrop[] = [];

    /** The place of a character in the player's list, if the game knows it. The first, without an id. */
    const findIndex = (characters: readonly Json[], id?: string): number =>
        characters.findIndex((one) => {
            const known = readKnown(content, one);
            return known !== undefined && (id === undefined || known.id === id);
        });

    return {
        /** What was last known about the world. Undefined if there is nothing to go on from. */
        getWorld: (): SavedWorld | undefined =>
            world && { ...world, drops: [...world.drops, ...unknownDrops] },
        /** Call with what `restoreWorld` returns. */
        keepDrops(unknown: SavedDrop[]): void {
            unknownDrops = unknown;
            if (world)
                world = { ...world, drops: world.drops.filter((drop) => !unknown.includes(drop)) };
        },

        /** The characters of a player that the game knows, in the order in which they were created. */
        listCharacters: (key: string): SavedCharacter[] =>
            (people.get(key)?.characters ?? []).flatMap((one) => readKnown(content, one) ?? []),
        /** How many a player has in all, also those that the game doesn't know. */
        countCharacters: (key: string): number => people.get(key)?.characters.length ?? 0,
        /**
         * A character to go on with, if the game knows it: the one with this id, or else the player's
         * first.
         */
        findCharacter(key: string, id?: string): SavedCharacter | undefined {
            const person = people.get(key);
            const found = person?.characters[findIndex(person.characters, id)];
            if (!person || !isRecord(found)) return undefined;
            const { character, unread, leftOver: odd } = readCharacter(found);
            leftOver.push(...odd);
            person.unknown.set(character.id, unread);
            return character;
        },
        /** Call with what `restore` returns for the character that was found. */
        keepItems(key: string, id: string, unknown: readonly SavedItem[]): void {
            people
                .get(key)
                ?.unknown.get(id)
                ?.push(...unknown.map(toJson));
        },

        /** Adds a character to the player's, or brings the one with this id up to date. */
        recordPlayer(key: string, id: string, player: Parameters<typeof recordCharacter>[1]): void {
            const person = people.get(key) ?? createPerson();
            people.set(key, person);
            const { characters, unknown } = person;
            const { items, ...rest } = recordCharacter(content, player);
            // One that can't be understood stays as it is, whatever its id.
            const index = characters.findIndex(
                (one) => isRecord(one) && one.id === id && readClass(one) !== undefined,
            );
            characters[index === -1 ? characters.length : index] = {
                id,
                // With parts that this version doesn't know.
                ...(characters[index] as JsonRecord | undefined),
                ...rest,
                items: [...items.map(toJson), ...(unknown.get(id) ?? [])],
            };
        },
        /**
         * Forgets a character that the game knows. Entries that it can't use stay, whatever their id.
         * Returns what brings it back as it was, where it was.
         */
        deleteCharacter(key: string, id: string): () => void {
            const person = people.get(key);
            const index = person ? findIndex(person.characters, id) : -1;
            if (!person || index === -1) return () => {};
            const deleted = person.characters.splice(index, 1);
            const unknown = person.unknown.get(id);
            person.unknown.delete(id);
            return () => {
                person.characters.splice(index, 0, ...deleted);
                if (unknown) person.unknown.set(id, unknown);
            };
        },
        /** What is saved that someone has in the town. Nothing for someone new. */
        findAccount(key: string): SavedAccount {
            const person = people.get(key);
            if (!person) return { locker: [], scrap: 0, clothes: [] };
            const { read, unread } = readLocker(person.locker);
            person.waiting = unread;
            const { read: clothes, unread: odd } = readClothes(person.clothes);
            person.waitingClothes = odd;
            const collection = readCollection(person.collection);
            const { scrap } = person;
            return { locker: read, scrap, clothes, ...(collection && { collection }) };
        },
        /** Call with what `addAccount` returns for the account that was found. */
        keepWaiting(
            key: string,
            waiting: readonly SavedItem[],
            waitingClothes: readonly SavedGarment[],
        ): void {
            const person = people.get(key);
            person?.waiting.push(...waiting.map(toJson));
            person?.waitingClothes.push(...waitingClothes.map(toJson));
        },
        recordAccount(key: string, account: Account): void {
            const { locker, scrap, collection } = account;
            const person = people.get(key) ?? createPerson();
            people.set(key, person);
            person.locker = [...recordPlaced(content, locker).map(toJson), ...person.waiting];
            person.scrap = scrap;
            if (collection.kinds.length > 0 || person.collection)
                person.collection = {
                    ...person.collection,
                    ...{ kinds: [...collection.kinds], rewarded: [...collection.rewarded] },
                };
            person.clothes = [
                ...recordClothes(content, account).map(toJson),
                ...person.waitingClothes,
            ];
        },
        recordWorld(from: World): void {
            world = recordWorld(content, from);
        },

        toData(): SaveData {
            const { drops, ...rest } = world ?? { openRiftLevel: 1, discovered: [], drops: [] };
            return {
                world: {
                    ...worldExtra,
                    ...rest,
                    drops: [...[...drops, ...unknownDrops].map(toJson), ...unreadDrops],
                },
                players: [
                    ...[...people].map(
                        ([key, { characters, locker, scrap, clothes, collection, extra }]) => ({
                            key,
                            characters,
                            ...(locker.length > 0 && { locker }),
                            ...(scrap > 0 && { scrap }),
                            ...(clothes.length > 0 && { clothes }),
                            ...(collection && { collection }),
                            ...extra,
                        }),
                    ),
                    ...unreadPlayers,
                ],
                leftOver,
                ...(data?.extra && { extra: data.extra }),
            };
        },
    };
}
