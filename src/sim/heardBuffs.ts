import type { Buff } from './buffs.ts';
import type { BuffName } from './names.ts';
import type { Actor } from './world.ts';

// A player's client replays how they walk and use skills, but hears only a moment later what the server has given them
// or taken from them. Until an input of theirs has heard of it, their pace goes by what they had before, on both sides. So
// both have them at the same place after the same input.
//
// For that, the server keeps what they had before each such change, and lets time pass for all of that as for what they
// have now. What clients replay happens to each of them by itself, as it would on their client.

/** What the client of a player knows of a buff. */
export type HeardBuff = Pick<Buff, 'stacks' | 'ticksLeft' | 'source' | 'from'>;
export type HeardBuffs = Readonly<Record<BuffName, HeardBuff>>;

/** Changes of a tick that only the server knew of when they happened. */
export interface BuffNews {
    /** The first snapshot that tells of them. `Infinity` until the end of the tick that they happened in. */
    readonly tick: number;
    /** All that they would have now without these changes and those that came later. */
    readonly was: HeardBuffs;
}

type Informed = Pick<Actor, 'buffs' | 'news'>;

/**
 * Which buffs of someone count: those that their client has `heard` of, by which they really walk and use skills, or
 * all that they have `now`. They differ only for players, and only for a moment.
 */
export type CountedBuffs = 'heard' | 'now';

declare const PACED: unique symbol;
/** Someone with the buffs that their pace goes by. Only `countBuffs` makes one, so that nobody asks without saying which. */
export type Paced = Actor & { readonly [PACED]: true };

/** Someone with only the buffs that their client knew of. With all of them, for whoever has no client. */
export function asHeard(actor: Actor): Actor {
    const [oldest] = actor.news ?? [];
    return oldest ? { ...actor, buffs: oldest.was } : actor;
}

export const countBuffs = (actor: Actor, counted: CountedBuffs): Paced =>
    (counted === 'heard' ? asHeard(actor) : actor) as Paced;

/**
 * Whether something is so by what they have and also by what their client has heard of. For what someone needs: they get it
 * on both sides after the same input, and never use what is already gone.
 */
export function isSoForBoth(actor: Actor, isSo: (one: Actor) => boolean): boolean {
    const heard = asHeard(actor);
    return isSo(actor) && (heard === actor || isSo(heard));
}

/** Without what only the server knows, such as how long each stack lasts. */
const hearOf = (buffs: Actor['buffs']): HeardBuffs =>
    Object.fromEntries(
        Object.entries(buffs).map(([name, { stacks, ticksLeft, source, from }]) => [
            name,
            { stacks, ticksLeft, source, ...(from && { from }) },
        ]),
    );

/** Call before something changes buffs that clients don't replay. Does nothing for those who have no client. */
export function noteNews(actor: Informed): void {
    const { news, buffs } = actor;
    // Several within a tick are heard of together.
    if (!news || news.at(-1)?.tick === Infinity) return;
    actor.news = [...news, { tick: Infinity, was: hearOf(buffs) }];
}

/**
 * Changes buffs in a way that clients replay. It happens at once, and also to all that they had before the news. If
 * `change` returns false for what they have or for what their client has heard of, nothing happens to any of it, such as when
 * they can't pay. Returns whether it happened.
 */
export function changeForBoth(actor: Actor, change: (one: Actor) => boolean | void): boolean {
    const { news } = actor;
    if (!news) return change(actor) !== false;
    const changed: BuffNews[] = [];
    for (const { tick, was } of news) {
        const one: Actor = { ...actor, buffs: was };
        delete one.news;
        const isRefused = change(one) === false;
        if (isRefused && changed.length === 0) return false;
        changed.push({ tick, was: hearOf(one.buffs) });
    }
    let next = news;
    // Nothing of it is news.
    delete actor.news;
    try {
        if (change(actor) === false) return false;
        next = changed;
        return true;
    } finally {
        // Also if the content behind it fails.
        actor.news = next;
    }
}

/** What someone has of a buff in `was` and not in `now`, or otherwise. Undefined for nothing. */
export function listDifferences(
    was: HeardBuffs,
    now: HeardBuffs,
): (readonly [BuffName, HeardBuff | undefined])[] {
    const names = new Set([...Object.keys(was), ...Object.keys(now)]);
    return [...names]
        .filter((name) => !isSameBuff(was[name], now[name]))
        .map((name) => [name, was[name]] as const);
}

const isSameBuff = (a: HeardBuff | undefined, b: HeardBuff | undefined): boolean =>
    a === b ||
    (a !== undefined &&
        b !== undefined &&
        a.stacks === b.stacks &&
        a.ticksLeft === b.ticksLeft &&
        a.source === b.source &&
        a.from?.x === b.from?.x &&
        a.from?.y === b.from?.y);

/** Their client has heard of everything up to this tick. */
export function hearNews(actor: Informed, heard: number): void {
    if (actor.news?.some(({ tick }) => tick <= heard))
        actor.news = actor.news.filter(({ tick }) => tick > heard);
}

/**
 * Call at the end of a tick, before anyone is told of it. What is older than `longest` ticks counts from now on, whatever
 * their client says and also if it says nothing.
 */
export function settleNews(actors: readonly Informed[], tick: number, longest: number): void {
    for (const actor of actors) {
        hearNews(actor, tick - longest);
        const last = actor.news?.at(-1);
        if (!actor.news || last?.tick !== Infinity) continue;
        const others = actor.news.slice(0, -1);
        // Such as more of what they had no room for.
        const isNothing = listDifferences(last.was, actor.buffs).length === 0;
        actor.news = isNothing ? others : [...others, { ...last, tick }];
    }
}
