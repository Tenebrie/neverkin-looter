import type { Content } from '../sim/content.ts';
import type { SavedCharacter, SavedDrop, SavedItem, SavedWorld } from '../sim/savedGame.ts';
import {
    getExtra,
    isKnownCharacter,
    recordCharacter,
    recordWorld,
    WORLD_PARTS,
} from '../sim/savedGame.ts';
import type { World } from '../sim/world.ts';
import type { Json, JsonRecord } from './migrations/allMigrations.ts';
import type { SaveData } from './saveFormat.ts';
import { isRecord, readCharacter, readClass, readWorld } from './saveFormat.ts';

interface Person {
    /**
     * As they are in the file. The first whose class and body the game has is played. Any others wait
     * for a version of the game that has theirs.
     */
    characters: Json[];
    /** Which one is played. Undefined for a new one, until it is recorded. */
    playing: number | undefined;
    /** Items of that one that aren't in the game, but stay in the file. */
    unknown: Json[];
    /** What else the file says about the player. */
    extra?: JsonRecord;
}

export type GameRecord = ReturnType<typeof createGameRecord>;

/** Types of ours as plain data, which they are. */
const toJson = (value: object): JsonRecord => value as JsonRecord;

/**
 * What is saved of a game, in memory: everyone who ever played it, by key, and the world. It starts
 * from a save if there is one, and keeps whatever the game can't use as it was.
 */
export function createGameRecord(content: Content, data?: SaveData) {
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
            const extra = toJson(getExtra(player, { key: true, characters: true }));
            const person = { characters, playing: undefined, unknown: [], extra };
            people.set(player.key as string, person);
        }
    }
    const first = data && readWorld(data.world);
    leftOver.push(...(first?.leftOver ?? []));
    let world: SavedWorld | undefined = first?.world;
    const unreadDrops = first?.unread ?? [];
    const worldExtra = data && toJson(getExtra(data.world, WORLD_PARTS));
    /** Those on the ground that aren't in the game. */
    let unknownDrops: SavedDrop[] = [];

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

        /** The character that this player goes on with, if there is one that the game knows. */
        findCharacter(key: string): SavedCharacter | undefined {
            const person = people.get(key);
            if (!person) return undefined;
            const { characters } = person;
            const playing = characters.findIndex(
                (character) =>
                    readClass(character) !== undefined &&
                    isRecord(character) &&
                    isKnownCharacter(content, readCharacter(character).character),
            );
            const found = characters[playing];
            if (!isRecord(found)) return undefined;
            const { character, unread, leftOver: odd } = readCharacter(found);
            leftOver.push(...odd);
            Object.assign(person, { playing, unknown: unread });
            return character;
        },
        /** Call with what `restore` returns for the character that was found. */
        keepItems(key: string, unknown: readonly SavedItem[]): void {
            people.get(key)?.unknown.push(...unknown.map(toJson));
        },

        recordPlayer(key: string, player: Parameters<typeof recordCharacter>[1]): void {
            const person = people.get(key) ?? { characters: [], playing: undefined, unknown: [] };
            people.set(key, person);
            const { items, ...rest } = recordCharacter(content, player);
            person.playing ??= person.characters.length;
            const before = person.characters[person.playing];
            person.characters[person.playing] = {
                // With parts that this version doesn't know.
                ...(isRecord(before) && before),
                ...rest,
                items: [...items.map(toJson), ...person.unknown],
            };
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
                    ...[...people].map(([key, { characters, extra }]) => ({
                        key,
                        characters,
                        ...extra,
                    })),
                    ...unreadPlayers,
                ],
                leftOver,
                ...(data?.extra && { extra: data.extra }),
            };
        },
    };
}
