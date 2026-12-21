import type { PlacedMonster, Rng } from '../sim/api.ts';
import { getNextFloat, getRandomInt } from '../sim/api.ts';
import type { actors } from './allActors.ts';
import type { Modifier } from './eliteModifiers.ts';
import { LEADER_MODIFIERS, PACK_MODIFIERS } from './eliteModifiers.ts';

export type Monster = keyof typeof actors;

/** Monsters that stand, wake and fight together, before they have a place. */
export type Pack = readonly (Omit<PlacedMonster, 'position'> & { kind: Monster })[];

const group = (...members: readonly (readonly [Monster, number])[]): Pack =>
    members.flatMap(([kind, count]) => Array.from({ length: count }, () => ({ kind })));

export const pick = <T>(rng: Rng, list: readonly [T, ...T[]]): T =>
    list[getRandomInt(rng, 0, list.length - 1)] ?? list[0];

export function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
    return list
        .map((item) => ({ item, order: getNextFloat(rng) }))
        .sort((a, b) => a.order - b.order)
        .map(({ item }) => item);
}

/** A few who are only dangerous together. */
export const createEasyPack = (rng: Rng): Pack =>
    pick(rng, [
        group(['grunt', 4]),
        group(['grunt', 3], ['spitter', 1]),
        group(['grunt', 2], ['spitter', 1]),
        group(['rimeling', 3], ['emberSpitter', 1]),
        group(['grunt', 2], ['emberSpitter', 1]),
    ]);

/** Kinds that cover for each other. */
export const createMixedPack = (rng: Rng): Pack =>
    pick(rng, [
        group(['grunt', 4], ['spitter', 1]),
        group(['grunt', 2], ['spitter', 2]),
        group(['brute', 1], ['grunt', 2]),
        group(['brute', 1], ['spitter', 2]),
        group(['grunt', 4], ['mender', 1]),
        group(['brute', 1], ['grunt', 2], ['mender', 1]),
        group(['rimeling', 4], ['spitter', 1]),
        group(['brute', 1], ['emberSpitter', 2]),
        group(['rimeling', 3], ['emberSpitter', 1]),
    ]);

/** Far too many of the smallest. */
export const createSwarm = (rng: Rng): Pack => group(['grunt', getRandomInt(rng, 5, 6)]);

/** A few of one kind, all with the same modifier. */
export function createMagicPack(rng: Rng): Pack {
    const [kind, count] = pick<readonly [Monster, number]>(rng, [
        ['grunt', 4],
        ['grunt', 3],
        ['spitter', 3],
        ['emberSpitter', 3],
        ['rimeling', 4],
        ['brute', 2],
    ]);
    const [modifier = 'volatile'] = shuffle(rng, PACK_MODIFIERS);
    return Array.from({ length: count }, () => ({ kind, buffs: { magic: 1, [modifier]: 1 } }));
}

const NAMES = [
    ...['Old Snag', 'Auntie Gnash', 'Mister Teeth', 'Sir Bonk', 'Grumblebelly', 'Little Doom'],
    ...['Uncle Crunch', 'Mudwig', 'Lady Splat', 'Gristle', 'Big Regret', 'Nobody Nice'],
    ...['Bogdan', 'Captain Elbows', 'Mother Thud', 'Skrunk', 'Professor Ouch', 'Wee Calamity'],
] as const;
const EPITHETS = [
    ...['the Unwashed', 'the Loud', 'the Overdue', 'the Misunderstood', 'the Unread'],
    ...['of the Wrong Door', 'the Damp', 'the Uninvited', 'the Third', 'the Very Awake'],
    ...['the Unlicensed', 'the Previous Tenant'],
] as const;

/** A named leader with a few followers. */
export function createRarePack(rng: Rng): Pack {
    const kind = pick<Monster>(rng, ['grunt', 'brute', 'spitter', 'brute']);
    const modifiers: Modifier[] = shuffle(rng, LEADER_MODIFIERS).slice(0, getRandomInt(rng, 2, 3));
    const buffs = Object.fromEntries(['rare', ...modifiers].map((name) => [name, 1]));
    const label = `${pick(rng, NAMES)} ${pick(rng, EPITHETS)}`;
    const followers = pick(rng, [
        group(['grunt', 4]),
        group(['grunt', 3], ['mender', 1]),
        group(['grunt', 2], ['spitter', 1]),
        group(['rimeling', 3], ['emberSpitter', 1]),
    ]);
    return [{ kind, buffs, label }, ...followers];
}
