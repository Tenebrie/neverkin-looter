import type { Buff } from './buffs.ts';
import type { BuffName } from './names.ts';
import type { Actor } from './world.ts';

// A player's client replays how they walk and use skills, but hears only a moment later what the server has given them
// or taken from them. Until an input of theirs has heard of it, their pace goes by what they had before, on both sides. So
// both have them at the same place after the same input.

/** What the client of a player knows of a buff. */
export type HeardBuff = Pick<Buff, 'stacks' | 'ticksLeft' | 'source'>;

/** A change that only the server knew of when it happened. */
export interface BuffNews {
    /** The first snapshot that tells of it. `Infinity` until the end of the tick that it happened in. */
    readonly tick: number;
    readonly buff: BuffName;
    /** What they would have of it now without this and all that came later. Undefined for nothing. */
    readonly was: HeardBuff | undefined;
}

type Informed = Pick<Actor, 'buffs' | 'news'>;

declare const PACED: unique symbol;
/** Someone with the buffs that their pace goes by. Only `asHeard` makes one, so that nothing can ask past it. */
export type Paced = Actor & { readonly [PACED]: true };

/** The buffs that count for how fast someone walks and uses skills: those that their client knew of. All, for everyone else. */
export function asHeard(actor: Actor): Paced {
    const { news = [] } = actor;
    if (news.length === 0) return actor as Paced;
    // The oldest last, as each says how it was before all that came later.
    return { ...actor, buffs: news.reduceRight(putBack, actor.buffs) } as Paced;
}

/** Without what only the server knows, such as how long each stack lasts. */
const hearOf = (buff: Buff | undefined): HeardBuff | undefined =>
    buff && { stacks: buff.stacks, ticksLeft: buff.ticksLeft, source: buff.source };

/** Call before something changes a buff that clients don't replay. Does nothing for those whom nobody predicts. */
export function noteNews(actor: Informed, buff: BuffName, was = actor.buffs[buff]): void {
    const { news } = actor;
    // Several within a tick are heard of together.
    if (!news || news.some((one) => one.buff === buff && one.tick === Infinity)) return;
    actor.news = [...news, { tick: Infinity, buff, was: hearOf(was) }];
}

/** The same buffs, but this one as it was. */
function putBack(
    buffs: Actor['buffs'],
    { buff, was }: Pick<BuffNews, 'buff' | 'was'>,
): Actor['buffs'] {
    if (was) return { ...buffs, [buff]: was };
    return Object.fromEntries(Object.entries(buffs).filter(([name]) => name !== buff));
}

/** Changes buffs in a way that clients replay. It works at once, and also on what they had before the news. */
export function changeForBoth(actor: Actor, change: (one: Actor) => void): void {
    const { news, buffs } = actor;
    // Nothing of it is news.
    delete actor.news;
    const changed = news?.map((one) => {
        const before: Actor = { ...actor, action: null, buffs: putBack(buffs, one) };
        change(before);
        return { ...one, was: hearOf(before.buffs[one.buff]) };
    });
    change(actor);
    if (changed) actor.news = changed;
}

/** Their client has heard of everything up to this tick. */
export function hearNews(actor: Informed, heard: number): void {
    if (actor.news?.some(({ tick }) => tick <= heard))
        actor.news = actor.news.filter(({ tick }) => tick > heard);
}

/** Call at the end of a tick, before anyone is told of it. */
export function dateNews(actors: readonly Informed[], tick: number): void {
    for (const actor of actors)
        if (actor.news?.some((one) => one.tick === Infinity))
            actor.news = actor.news.map((one) => (one.tick === Infinity ? { ...one, tick } : one));
}
