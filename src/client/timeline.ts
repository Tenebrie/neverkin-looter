import { SNAPSHOT_TICKS } from '../net/protocol.ts';
import type { TimedEvent } from '../net/snapshot.ts';
import type { ItemDrop } from '../sim/loot.ts';
import type { Tie } from '../sim/ties.ts';
import type { Entity } from '../sim/entities.ts';
import type { Actor } from '../sim/world.ts';
import { interpolate } from './timing.ts';

/** If we are this far off the server's time, jump instead of catching up gradually. */
const JUMP_TICKS = 30;
const MAX_DELAY_TICKS = 15;
/**
 * This many snapshots without a frame in between means we were stalled, such as in a hidden tab.
 * That says nothing about the connection, so it must not increase the delay.
 */
const STALLED_SNAPSHOTS = 4;

/** What there is besides actors, which nothing moves gradually: it is one way in one snapshot and another in the next. */
export interface Scene {
    readonly plainEntities: readonly Entity[];
    readonly drops: readonly ItemDrop[];
    readonly ties: readonly Tie[];
}

const EMPTY: Scene = { plainEntities: [], drops: [], ties: [] };

/** An event of the server. One that we foresaw comes along too, as the picture gets there only then. */
export type ShownEvent = TimedEvent & { isShown?: true };

/** Ticks after which about a third is left of how far ahead a wind-up is shown that a hit has set back. */
const REWINDS = 2.5;

/**
 * Winds an attack back where a hit has set it back, rather than have it jump, as its body and its warning go by it. It
 * is right again long before anything lands, as nothing is set back in the last moment, see `setBacks.ts`.
 */
function createShownWindups() {
    let last = new Map<number, { skill: string; elapsed: number; time: number }>();
    return {
        smooth(actors: readonly Actor[], time: number): Actor[] {
            const next: typeof last = new Map();
            const shown = actors.map((actor) => {
                const { id, action } = actor;
                if (!action || action.executed) return actor;
                const before = last.get(id);
                const ahead = before?.skill === action.skill ? before.elapsed - action.elapsed : 0;
                const left =
                    before && ahead > 0
                        ? ahead * Math.exp(-Math.max(0, time - before.time) / REWINDS)
                        : 0;
                const elapsed = action.elapsed + left;
                next.set(id, { skill: action.skill, elapsed, time });
                return left > 0 ? { ...actor, action: { ...action, elapsed } } : actor;
            });
            last = next;
            return shown;
        },
    };
}

/**
 * Plays back snapshots slightly in the past, so there is nearly always a next one to move towards.
 * The delay adapts to how unevenly snapshots arrive. Times are in server ticks.
 */
export function createTimeline() {
    let snapshots: { tick: number; actors: readonly Actor[]; scene: Scene }[] = [];
    let events: ShownEvent[] = [];
    /** The same ones, until the actors come to them. */
    let arrivals: TimedEvent[] = [];
    let serverTime = 0;
    let jitter = 0;
    /** As of the last frame, to go back to if we turn out to be stalled. */
    let jitterAtFrame = 0;
    let delay = SNAPSHOT_TICKS;
    let sinceFrame = 0;
    const windups = createShownWindups();

    return {
        /** How far behind the server's estimated time we show things, in ticks. */
        get delay() {
            return delay;
        },

        add(
            tick: number,
            actors: readonly Actor[],
            newEvents: readonly ShownEvent[],
            scene: Scene = EMPTY,
        ): void {
            const error = tick - serverTime;
            sinceFrame++;
            const stalled = sinceFrame > STALLED_SNAPSHOTS;
            if (snapshots.length === 0 || stalled || Math.abs(error) > JUMP_TICKS) {
                serverTime = tick;
                jitter = jitterAtFrame;
            } else {
                serverTime += error * 0.1;
                jitter = Math.max(Math.abs(error), jitter * 0.98);
            }
            // A second one of the same tick means that the world was changed while it is paused, such as
            // from the terminal. Time won't get there until it goes on, so that is shown at once.
            const isPaused = snapshots.at(-1)?.tick === tick;
            snapshots = [
                ...(isPaused ? [] : snapshots.filter((snapshot) => snapshot.tick < tick)),
                { tick, actors, scene },
            ];
            events.push(...newEvents);
            arrivals.push(...newEvents);
        },

        /** Moves on by the given number of ticks, and returns the time to show. */
        advance(ticks: number): number {
            // After a stall, `add` has already caught up with the server.
            if (sinceFrame <= STALLED_SNAPSHOTS) serverTime += ticks;
            sinceFrame = 0;
            jitterAtFrame = jitter;
            const wanted = Math.min(SNAPSHOT_TICKS + jitter, MAX_DELAY_TICKS);
            delay += (wanted - delay) * Math.min(1, ticks * 0.05);
            const time = serverTime - delay;
            while (snapshots[1] && snapshots[1].tick <= time) snapshots.shift();
            return time;
        },

        /** The tick that is really on screen at that time, as nothing moves beyond the last snapshot. */
        seenAt(time: number): number | undefined {
            const [from, to = from] = snapshots;
            return from && to && Math.min(to.tick, Math.max(from.tick, time));
        },

        /** The actors at a time returned by `advance`. */
        actorsAt(time: number): Actor[] {
            const [from, to = from] = snapshots;
            if (!from || !to) return [];
            const span = to.tick - from.tick;
            const amount = span > 0 ? Math.min(1, Math.max(0, (time - from.tick) / span)) : 1;
            const behind = (1 - amount) * span;
            const shown = interpolate(from.actors, to.actors, amount).map((actor) =>
                actor.action
                    ? {
                          ...actor,
                          action: {
                              ...actor.action,
                              elapsed: Math.max(0, actor.action.elapsed - behind),
                          },
                      }
                    : actor,
            );
            return windups.smooth(shown, time);
        },

        /** Everything else as of the time that `advance` returned last. */
        get scene(): Scene {
            return snapshots[0]?.scene ?? EMPTY;
        },

        /**
         * Returns each event once, also those that we foresaw, as soon as the actors are on their way to where they were in
         * its tick, which is a snapshot earlier.
         */
        takeArrivals(time: number): TimedEvent[] {
            const isDue = ({ tick }: TimedEvent) => tick - SNAPSHOT_TICKS <= time;
            const due = arrivals.filter(isDue);
            arrivals = arrivals.filter((one) => !isDue(one));
            return due;
        },

        /** Returns each event once, when its time has come. */
        takeEvents(time: number): ShownEvent[] {
            const due = events.filter(({ tick }) => tick <= time);
            events = events.filter(({ tick }) => tick > time);
            return due;
        },
    };
}
