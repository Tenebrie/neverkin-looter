import type { PlacedMonster, Rng, UnitRankDef } from '../sim/api.ts';
import { getNextFloat, getRandomInt, rollUnitSize } from '../sim/api.ts';
import { actors } from './allActors.ts';
import type { eliteBuffs, Modifier } from './eliteModifiers.ts';
import { pick, shuffle } from './randomPicks.ts';
import type { Cast, Monster } from './riftCasts.ts';
import { isSwarm } from './riftCasts.ts';
import { getFitting, isFitting, LEADER_MODIFIERS, PACK_MODIFIERS } from './eliteModifiers.ts';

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

/** Everyone in a cast who fights, and so can be met alone. */
const everyone = ({ melee, ranged }: Cast): readonly [Monster, ...Monster[]] => [
    ...melee,
    ...ranged,
];

/** One unit of anyone. */
export const createEasyPack = (rng: Rng, cast: Cast): Pack => group(rng, pick(rng, everyone(cast)));

const isAlone = ({ alone = [] }: Cast, kind: Monster): boolean => alone.includes(kind);

/** Joined by one unit more, of anyone of whom the pack may have another. */
export function addEasyPack(rng: Rng, cast: Cast, pack: Pack): Pack {
    const isTaken = (kind: Monster) =>
        isAlone(cast, kind) && pack.some((unit) => unit.some((one) => one.kind === kind));
    const [first = cast.ranged[0], ...others] = everyone(cast).filter((kind) => !isTaken(kind));
    return [...pack, ...group(rng, pick(rng, [first, ...others]))];
}

/** Two kinds for a pack of two units: the same twice, or someone else for the second where only one may be there. */
function pairUp(rng: Rng, cast: Cast, kind: Monster, from: readonly Monster[]): [Monster, Monster] {
    if (!isAlone(cast, kind)) return [kind, kind];
    const [first = cast.ranged[0], ...others] = from.filter((one) => !isAlone(cast, one));
    return [kind, pick(rng, [first, ...others])];
}

/** How many of the packs that can have someone to help them do, from 0 to 1. */
const HELPED = 0.5;

/** Sometimes a unit that helps the rest of a pack, if the cast has one. */
function rollHelpers(rng: Rng, { support }: Cast): Pack {
    const [first, ...others] = support;
    if (first === undefined || getNextFloat(rng) >= HELPED) return [];
    return group(rng, pick(rng, [first, ...others]));
}

/** Some in front, some who shoot from behind them, and sometimes someone who helps both. */
export const createMixedPack = (rng: Rng, cast: Cast): Pack => [
    ...group(rng, pick(rng, cast.melee), pick(rng, cast.ranged)),
    ...rollHelpers(rng, cast),
];

/** The same with this one to help them for sure. */
export const createSupportedPack = (rng: Rng, cast: Cast, helper: Monster): Pack => [
    ...group(rng, pick(rng, cast.melee), pick(rng, cast.ranged)),
    ...group(rng, helper),
];

/** Far too many of the smallest, or else a crowd of whoever comes at you. */
export function createCrowd(rng: Rng, cast: Cast): Pack {
    const { melee } = cast;
    const swarm = melee.find(isSwarm);
    if (swarm) return group(rng, swarm);
    const kind = pick(rng, melee);
    return group(rng, ...pairUp(rng, cast, kind, melee));
}

/** One swarm, or two units of something larger, all with the same modifier. */
export function createMagicPack(rng: Rng, cast: Cast): Pack {
    const kind = pick(rng, everyone(cast));
    const kinds = isSwarm(kind) ? [kind] : pairUp(rng, cast, kind, everyone(cast));
    const units = kinds.map((one) => ({ kind: one, size: rollUnitSize(rng, actors[one]) }));
    const fitting = getFitting(PACK_MODIFIERS, Math.max(...units.map(({ size }) => size)));
    const [modifier = 'volatile'] = shuffle(rng, fitting);
    return units.map((one) => unit(rng, one.kind, { magic: 1, [modifier]: 1 }, one.size));
}

/** Something to meet in a passage, where a swarm would be too much. */
export function createStragglers(rng: Rng, cast: Cast): Unit {
    const [first = cast.ranged[0], ...others] = everyone(cast).filter((kind) => !isSwarm(kind));
    return unit(rng, pick(rng, [first, ...others]));
}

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

/**
 * Someone with a name, and a few followers. They stand alone, so that they stand out, except for the
 * members of a swarm, whose leader carries the name.
 */
export function createRarePack(rng: Rng, cast: Cast): Pack {
    const kind = pick(rng, everyone(cast));
    const size = isSwarm(kind) ? rollUnitSize(rng, actors[kind]) : 1;
    const modifiers: Modifier[] = shuffle(rng, getFitting(LEADER_MODIFIERS, size)).slice(
        0,
        getRandomInt(rng, ...RARE_MODIFIERS),
    );
    const buffs = Object.fromEntries(['rare', ...modifiers].map((name) => [name, 1]));
    const label = createRareName(rng);
    const named = unit(rng, kind, buffs, size).map((member, index) =>
        index === 0 ? { ...member, label } : member,
    );
    // Whoever does what the named one doesn't.
    if (!cast.ranged.includes(kind))
        return [named, ...group(rng, pick(rng, cast.ranged)), ...rollHelpers(rng, cast)];
    // Among a swarm, nobody would notice them.
    const [first = cast.melee[0], ...others] = cast.melee.filter((one) => !isSwarm(one));
    return [named, ...group(rng, pick(rng, [first, ...others])), ...rollHelpers(rng, cast)];
}
