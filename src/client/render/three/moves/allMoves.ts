import type { Move } from '../../../../sim/vfx.ts';
import { freeMoves } from './freeMoves.ts';
import { meleeMoves } from './meleeMoves.ts';
import type { Track } from './moveCurves.ts';
import type { AnyMove, Carriage, Grip, Moment, Sticks } from './moveTypes.ts';
import { RESTS } from './moveTypes.ts';
import { rangedMoves } from './rangedMoves.ts';

/** Every move, whatever its kind. */
export const allMoves: Readonly<Record<Move, AnyMove>> = {
    ...meleeMoves,
    ...rangedMoves,
    ...freeMoves,
};

export const MOVE_NAMES = Object.keys(allMoves) as Move[];
export const isMove = (pose: string): pose is Move => Object.hasOwn(allMoves, pose);

/** How many legs a body has. */
export type LegCount = 2 | 4;

/** Everything a move decides, as single numbers. */
type Channel =
    | `hand${'X' | 'Y' | 'Z'}`
    | `other${'X' | 'Y' | 'Z'}`
    | 'yaw'
    | 'pitch'
    | 'roll'
    | 'both'
    | keyof Carriage;

/** A move with one way to hold a weapon, ready to be played. Channels that it leaves alone are missing. */
export interface Clip {
    tracks: Readonly<Partial<Record<Channel, Track>>>;
    then: Move | undefined;
    throws: AnyMove['throws'];
    /** Whether the weapon gets stuck in the ground, and when. */
    sticks: Sticks | undefined;
    /** The moment before the hit at which everything is drawn back, see `MoveTimes.hold`. */
    ready: number;
    /** Whether it uses the weapon, rather than just having it in the hand. */
    usesWeapon: boolean;
}

/** Weapons too long to be waved about, which are carried upright through moves that don't use them. */
export const LONG: readonly Grip[] = ['pole', 'staff'];
/** Where an empty hand hangs. */
const HANGING = RESTS.fist.hand;
/** How much of the way back to rest a move goes after its last moment, before it ends. */
const RELAX = 0.35;

/** What a moment says, number by number. */
function listChannels({ at, hand, other, ...rest }: Moment): [Channel, number, number][] {
    return [
        ...(hand
            ? ([
                  ['handX', at, hand[0]],
                  ['handY', at, hand[1]],
                  ['handZ', at, hand[2]],
              ] as [Channel, number, number][])
            : []),
        ...(other
            ? ([
                  ['otherX', at, other[0]],
                  ['otherY', at, other[1]],
                  ['otherZ', at, other[2]],
              ] as [Channel, number, number][])
            : []),
        ...Object.entries(rest).map(([channel, value]): [Channel, number, number] => [
            channel as Channel,
            at,
            value,
        ]),
    ];
}

/** Adds what goes without saying: that a move starts at rest, and how far it goes back at its end. */
function createTrack(
    channel: Channel,
    moments: [at: number, value: number][],
    rest: number,
): Track {
    const all = moments.toSorted(([a], [b]) => a - b);
    const last = all.at(-1)?.[1] ?? rest;
    if ((all[0]?.[0] ?? 0) > -1) all.unshift([-1, rest]);
    const end = channel === 'spin' ? Math.round(last) : last + (rest - last) * RELAX;
    if ((all.at(-1)?.[0] ?? 0) < 1) all.push([1, end]);
    // The two halves take different times, so there has to be a moment between them.
    const next = all.findIndex(([at]) => at >= 0);
    const [after, before] = [all[next], all[next - 1]];
    if (after && before && after[0] > 0) {
        const part = -before[0] / (after[0] - before[0]);
        all.splice(next, 0, [0, before[1] + (after[1] - before[1]) * part]);
    }
    return { ats: all.map(([at]) => at), values: all.map(([, value]) => value) };
}

/** Moments later than this are on the way to the hit. */
const LATEST_READY = -0.25;
/** Where a move is ready that says nothing about it. */
const USUAL_READY = -0.4;

/** The last moment before it strikes. */
function findReady(moments: readonly Moment[]): number {
    const early = moments.map(({ at }) => at).filter((at) => at > -1 && at <= LATEST_READY);
    return early.length > 0 ? Math.max(...early) : USUAL_READY;
}

function createClip(move: AnyMove, grip: Grip, legs: LegCount): Clip | undefined {
    const usesWeapon = 'hands' in move;
    const own = usesWeapon
        ? (move.hands as Partial<Record<Grip, readonly Moment[]>>)[grip]
        : ((legs === 4 ? move.onFourLegs : undefined) ?? move.moments);
    if (!own) return undefined;
    const rest = RESTS[grip];
    const found = new Map<Channel, [number, number][]>();
    const addAll = (moments: readonly Moment[]) => {
        const taken = new Set(found.keys());
        for (const moment of moments)
            for (const [channel, at, value] of listChannels(moment)) {
                if (taken.has(channel)) continue;
                const known = found.get(channel) ?? [];
                known.push([at, value]);
                found.set(channel, known);
            }
    };
    addAll(own);
    if (usesWeapon && legs === 4) addAll(move.bodyOnFourLegs ?? []);
    if (usesWeapon) addAll(move.body);
    const isFree = !usesWeapon && found.has('handX');
    const { hand } = usesWeapon || rest.both > 0 ? rest : { hand: HANGING };
    const rests: Partial<Record<Channel, number>> = {
        ...{ handX: hand[0], handY: hand[1], handZ: hand[2] },
        ...{ otherX: HANGING[0], otherY: HANGING[1], otherZ: -HANGING[2] },
        ...{ yaw: rest.yaw, pitch: rest.pitch, roll: rest.roll, both: rest.both },
        ...(isFree && { ...rest.carried, both: 0 }),
    };
    if (isFree) {
        const { throws } = move;
        const isThrown = throws?.what === grip;
        const isLong = LONG.includes(grip) && !isThrown;
        for (const channel of ['yaw', 'pitch', 'roll', 'both'] as const)
            if (isLong || !found.has(channel)) found.set(channel, [[0, rests[channel] ?? 0]]);
    }
    // Used as it is usually held, also by those who carry it another way, see `Rest.alone`.
    if (usesWeapon)
        for (const channel of ['yaw', 'pitch', 'roll', 'both'] as const)
            if (!found.has(channel)) found.set(channel, [[0, rests[channel] ?? 0]]);
    const tracks: Partial<Record<Channel, Track>> = {};
    for (const [channel, moments] of found)
        tracks[channel] = createTrack(channel, moments, rests[channel] ?? 0);
    const ready = findReady(own);
    const sticks = usesWeapon && move.sticks?.grips.includes(grip) ? move.sticks : undefined;
    return { tracks, then: move.then, throws: move.throws, sticks, ready, usesWeapon };
}

const clips = new Map<string, Clip | undefined>();

/** A move as it is done with a weapon held like this. Undefined if such weapons don't do it. */
export function getClip(name: Move, grip: Grip, legs: LegCount = 2): Clip | undefined {
    const key = `${name} ${grip} ${legs}`;
    if (!clips.has(key)) clips.set(key, createClip(allMoves[name], grip, legs));
    return clips.get(key);
}
