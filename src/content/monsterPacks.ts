import type { PlacedMonster, Rng, UnitRankDef } from '../sim/api.ts';
import { getNextFloat, getRandomInt, rollUnitSize } from '../sim/api.ts';
import { actors } from './allActors.ts';
import type { eliteBuffs, Modifier } from './eliteModifiers.ts';
import { getFitting, isFitting, LEADER_MODIFIERS, PACK_MODIFIERS } from './eliteModifiers.ts';

export type Monster = keyof typeof actors;

/** A unit of one kind before it has a place, see `ActorDef.unitSize`. The first member leads. */
export type Unit = readonly (Omit<PlacedMonster, 'position' | 'unit'> & { kind: Monster })[];

/** Units that stand, wake and fight together. */
export type Pack = readonly Unit[];

/** A unit of a kind, as many as its kind says, or `size` if that was rolled already. */
const unit = (
    rng: Rng,
    kind: Monster,
    buffs?: Readonly<Record<string, number>>,
    size = rollUnitSize(rng, actors[kind]),
): Unit => Array.from({ length: size }, () => ({ kind, ...(buffs && { buffs }) }));

const group = (rng: Rng, ...kinds: readonly Monster[]): Pack =>
    kinds.map((kind) => unit(rng, kind));

export const pick = <T>(rng: Rng, list: readonly [T, ...T[]]): T =>
    list[getRandomInt(rng, 0, list.length - 1)] ?? list[0];

export function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
    return list
        .map((item) => ({ item, order: getNextFloat(rng) }))
        .sort((a, b) => a.order - b.order)
        .map(({ item }) => item);
}

/** From this rift level on, the rats that bite come as a swarm rather than a pair of runts. */
export const SWARM_LEVEL = 2;

/** The rats that bite. */
const getBiter = (level: number): Monster => (level < SWARM_LEVEL ? 'runt' : 'swarmRat');

/** One unit, or two that are only dangerous together. */
export function createEasyPack(rng: Rng, level = 1): Pack {
    const biter = getBiter(level);
    return group(
        rng,
        ...pick<readonly Monster[]>(rng, [
            [biter],
            ['rimeling'],
            ['quillRat'],
            ['emberSpitter'],
            ['quillRat', 'emberSpitter'],
        ]),
    );
}

/** Units that cover for each other. */
export function createMixedPack(rng: Rng, level = 1): Pack {
    const biter = getBiter(level);
    return group(
        rng,
        ...pick<readonly Monster[]>(rng, [
            [biter, 'quillRat'],
            ['brute', biter],
            ['brute', 'quillRat'],
            [biter, 'mender'],
            ['brute', 'quillRat', 'mender'],
            ['rimeling', 'quillRat'],
            ['brute', 'emberSpitter'],
            ['rimeling', 'emberSpitter'],
        ]),
    );
}

/** Far too many of the smallest. */
export const createSwarm = (rng: Rng, level = 1): Pack =>
    level < SWARM_LEVEL ? group(rng, 'runt', 'runt') : group(rng, 'swarmRat');

/** One swarm, or two units of something larger, all with the same modifier. */
export function createMagicPack(rng: Rng, level = 1): Pack {
    const kind = pick<Monster>(rng, [
        getBiter(level),
        'quillRat',
        'emberSpitter',
        'rimeling',
        'brute',
    ]);
    const sizes = Array.from({ length: kind === 'swarmRat' ? 1 : 2 }, () =>
        rollUnitSize(rng, actors[kind]),
    );
    const fitting = getFitting(PACK_MODIFIERS, Math.max(...sizes));
    const [modifier = 'volatile'] = shuffle(rng, fitting);
    return sizes.map((size) => unit(rng, kind, { magic: 1, [modifier]: 1 }, size));
}

/** Something to meet in a passage, where a swarm would be too much. */
export const createStragglers = (rng: Rng, level = 1): Unit =>
    unit(rng, level < SWARM_LEVEL ? 'runt' : pick<Monster>(rng, ['quillRat', 'rimeling']));

/** How many modifiers a rare unit has. */
const RARE_MODIFIERS = [2, 3] as const;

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

const createRareName = (rng: Rng): string => `${pick(rng, NAMES)} ${pick(rng, EPITHETS)}`;

/** The ranks that a unit can have, for whoever makes one outside of a pack. */
export const unitRanks = {
    magic: { modifiers: PACK_MODIFIERS, count: 1, fits: isFitting },
    rare: {
        modifiers: LEADER_MODIFIERS,
        count: RARE_MODIFIERS,
        fits: isFitting,
        createName: createRareName,
    },
} satisfies Partial<Record<keyof typeof eliteBuffs, UnitRankDef>>;

/** A named unit, whose name its leader carries, with a few followers. */
export function createRarePack(rng: Rng, level = 1): Pack {
    const biter = getBiter(level);
    const kind = pick<Monster>(rng, [biter, 'brute', 'quillRat', 'brute']);
    const size = rollUnitSize(rng, actors[kind]);
    const modifiers: Modifier[] = shuffle(rng, getFitting(LEADER_MODIFIERS, size)).slice(
        0,
        getRandomInt(rng, ...RARE_MODIFIERS),
    );
    const buffs = Object.fromEntries(['rare', ...modifiers].map((name) => [name, 1]));
    const label = createRareName(rng);
    const followers = pick<readonly Monster[]>(rng, [
        [biter],
        ['quillRat', 'mender'],
        [biter, 'quillRat'],
        ['rimeling', 'emberSpitter'],
    ]);
    const named = unit(rng, kind, buffs, size).map((member, index) =>
        index === 0 ? { ...member, label } : member,
    );
    return [named, ...group(rng, ...followers)];
}
