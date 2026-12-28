import type { ActorDef, Rng } from '../sim/api.ts';
import { actors } from './allActors.ts';
import { pick } from './randomPicks.ts';

export type Monster = keyof typeof actors;

/** Of a unit this large or larger, one is a whole pack, and nobody notices a single one of them. */
const SWARM_SIZE = 6;
export function isSwarm(kind: Monster): boolean {
    const { unitSize = 1 }: ActorDef = actors[kind];
    return (typeof unitSize === 'number' ? unitSize : unitSize[0]) >= SWARM_SIZE;
}

/** Coming at you, shooting from a distance, or only helping others, and so never alone. */
type Role = 'melee' | 'ranged' | 'support';

export interface Newcomer {
    kind: Monster;
    /** How it fights. Every cast has someone who comes at you and someone who keeps away. */
    role: Role;
    /** The rift level it was last seen at, if something took over from it. */
    until?: number;
    /** Never more than one unit of it in a pack, as two of them get in each other's way, or in everybody else's. */
    isAlone?: true;
    /** Props that it is easily taken for. As long as it sleeps, it stands beside those in its room, as they do. */
    standsAmong?: readonly string[];
    /** A prop that is under each of them as they sleep, and stays when they leave. */
    standsOn?: string;
}

/**
 * Who first shows up at each rift level: something new, and a variant of something known. They stay from then on.
 * Nobody new comes above the last of these, or where a level has none.
 */
type Newcomers = readonly (readonly Newcomer[])[];

/** How many kinds live in one rift, so that a fight stays readable. */
const CAST_SIZE = 3;

/** The kinds that live in one rift. */
export interface Cast {
    /** Those that come at you. */
    melee: readonly [Monster, ...Monster[]];
    ranged: readonly [Monster, ...Monster[]];
    /** Those that only help the others. */
    support: readonly Monster[];
    /** Those of them of whom a pack has one unit at most, if there are any. */
    alone?: readonly Monster[];
}

const isFilled = <T>(list: readonly T[]): list is readonly [T, ...T[]] => list.length > 0;

/** The same cast without its swarm. Every cast has someone else who comes at you, see `getCasts`. */
export function leaveOutSwarm(cast: Cast): Cast {
    const melee = cast.melee.filter((kind) => !isSwarm(kind));
    return isFilled(melee) ? { ...cast, melee } : cast;
}

/** Every way to choose this many of a list, in its order. */
function choose<T>(list: readonly T[], count: number): T[][] {
    if (count === 0) return [[]];
    return list.flatMap((first, index) =>
        choose(list.slice(index + 1), count - 1).map((rest) => [first, ...rest]),
    );
}

/** Whether someone shows up at this level who isn't in any rift below. */
export const isAnyoneNew = (newcomers: Newcomers, level: number): boolean =>
    (newcomers[level - 1]?.length ?? 0) > 0;

/** Everyone of these by what they do, or undefined if nobody comes at you or nobody keeps away. */
function sortCast(chosen: readonly Newcomer[]): Cast | undefined {
    const kindsOf = (wanted: Role) =>
        chosen.filter(({ role }) => role === wanted).map(({ kind }) => kind);
    const [melee, ranged, support] = [kindsOf('melee'), kindsOf('ranged'), kindsOf('support')];
    const alone = chosen.filter(({ isAlone }) => isAlone).map(({ kind }) => kind);
    return isFilled(melee) && isFilled(ranged)
        ? { melee, ranged, support, ...(alone.length > 0 && { alone }) }
        : undefined;
}

/** All of these in one cast, however many they are. */
export function createCast(newcomers: readonly Newcomer[]): Cast {
    const cast = sortCast(newcomers);
    if (!cast) throw new Error('A cast needs someone who comes at you and someone who keeps away');
    return cast;
}

/** Every cast that a rift of this level can have. Where someone is new, they are always among them. */
export function getCasts(newcomers: Newcomers, level: number): Cast[] {
    const known = newcomers
        .slice(0, level)
        .flat()
        .filter(({ until = Infinity }) => level <= until);
    const latest = newcomers[level - 1];
    return choose(known, Math.min(CAST_SIZE, known.length)).flatMap((chosen) => {
        const cast = sortCast(chosen);
        const hasNews =
            !latest?.length || chosen.some((one) => latest.includes(one) && !isSwarm(one.kind));
        // Alone in front, the swarm would be in nearly every pack.
        const hasFighter = cast?.melee.some((kind) => !isSwarm(kind));
        return cast && hasNews && hasFighter ? [cast] : [];
    });
}

/** Who lives in a rift of this level this time. */
export function rollCast(rng: Rng, newcomers: Newcomers, level: number): Cast {
    const casts = getCasts(newcomers, level);
    if (!isFilled(casts)) throw new Error(`Nobody lives in a rift of level ${level}`);
    return pick(rng, casts);
}
