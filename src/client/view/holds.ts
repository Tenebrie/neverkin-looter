import { getSize, isBoss } from '../../sim/actorStats.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { AttackKind, Content } from '../../sim/content.ts';
import { getActorDef } from '../../sim/content.ts';
import { getCarriesNow } from '../../sim/skills.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import { getWeight, hitFeel } from '../hitFeel.ts';
import type { RecoilView } from '../render/renderer.ts';
import { HEAVY_SHARE, isSteadfast, settle } from './recoils.ts';
import type { Strike } from './strikes.ts';

/** Seconds that a body takes to be where the simulation has it once it is let go, and to bend into a blow. */
const CATCHES_UP = 0.11;
const BENDS = 0.05;
/** `settle` has all but come to rest after this many times 1 / `pull`. */
const SETTLED = 4.7;
/**
 * Seconds that whoever should die of a hit of ours is held for longer until the server has said so, or else they would be
 * let go first and thrown after that.
 */
const DEATH_WAITS = 0.1;
/** Nobody is held further than this from where the simulation has them, in metres. */
const FURTHEST = 1;
/** Whoever goes further than this from one frame to the next was put somewhere else. */
const JUMP = 2.5;
/** Ticks from one tremble to the next. */
const TREMBLES = 2.5;
/**
 * How many times as long as one hold a body can be held before it has to rest, and how much of each tick without one is
 * rest. So many quick hits, or those of several players, can't keep it from moving. Whoever has been let go is only held
 * again with room for at least a part of a hold, `from`, or else they would stop in every frame.
 */
const REST = { room: 1.5, regains: 0.3, from: 0.6 };
/** Below this, nobody could see it. */
const LEAST = 0.002;
/** Time that jumps further than this, in ticks, means another world. */
const ELSEWHERE = 60;

interface Offset {
    at: Vec2;
    speed: Vec2;
}
const NOTHING: Offset = { at: { x: 0, y: 0 }, speed: { x: 0, y: 0 } };

interface Held {
    from: number;
    /** When it stops trembling, and when it is let go. */
    calmAt: number;
    until: number;
    kind: AttackKind;
    heading: number;
    /** How far it trembles at first, in metres. */
    trembles: number;
    /** Where it is held, once it was drawn there. */
    place: Vec2 | undefined;
    /** Where the simulation had them in the last frame, and how far from there they were drawn. */
    was: Vec2 | undefined;
    offset: Offset;
    /** How far it is bent, how far it should be while it is held, and in how many seconds it is upright again. */
    fold: Offset;
    bent: Vec2;
    recovers: number;
    /** Ticks that it was held lately, less what it has rested. */
    tired: number;
    updatedAt: number;
}

/** What is seen of someone who is held, or was until a moment ago. */
export interface HeldView extends Pick<RecoilView, 'fold' | 'tremble'> {
    /** Whether they don't move on their own. */
    isStill: boolean;
}

const isNear = ({ x, y }: Vec2) => Math.hypot(x, y) < LEAST;
/** The same thing `seconds` later, on its way to a goal that it takes so many seconds to get to. */
const settleTo = ({ at, speed }: Offset, goal: Vec2, takes: number, seconds: number): Offset => {
    const next = settle(
        { at: { x: at.x - goal.x, y: at.y - goal.y }, speed, pull: SETTLED / takes },
        seconds,
    );
    return { at: { x: next.at.x + goal.x, y: next.at.y + goal.y }, speed: next.speed };
};

/**
 * Holds bodies on the blade that has just met them: they stay where they are for a moment, bent into the blow and
 * trembling less and less, and then they are let go and catch up with where the simulation has them. Only the picture
 * knows of it. Bosses tremble, but nothing holds or bends them, and whoever dashes stays on their way.
 */
export function createHolds(content: Content) {
    const all = new Map<number, Held>();

    /** Lets time pass for how far it is bent and how far from its place it is, also past the moment that lets it go. */
    const pass = (one: Held, time: number) => {
        const held = Math.max(0, Math.min(time, one.until) - one.updatedAt) / TICK_RATE;
        const free = Math.max(0, time - Math.max(one.until, one.updatedAt)) / TICK_RATE;
        if (held > 0) one.fold = settleTo(one.fold, one.bent, BENDS, held);
        if (free > 0) {
            one.fold = settleTo(one.fold, NOTHING.at, one.recovers, free);
            one.offset = settleTo(one.offset, NOTHING.at, CATCHES_UP, free);
            one.tired = Math.max(0, one.tired - free * TICK_RATE * REST.regains);
        }
        one.updatedAt = Math.max(one.updatedAt, time);
    };

    return {
        /** A strike is shown. Returns when it lets go of them, which is at once if it doesn't hold them. */
        strike(
            { kind, heading, holds, share, isDeadly }: Strike,
            target: Actor,
            time: number,
        ): number {
            const before = all.get(target.id);
            if (holds <= 0) return Math.max(time, before?.until ?? 0);
            if (before) pass(before, time);
            const asked = holds * TICK_RATE;
            const left = Math.max(0, (before?.until ?? 0) - time);
            // One that comes meanwhile goes on for as long as it would alone, and never adds up.
            const more = Math.max(0, asked - left);
            const tired = before?.tired ?? 0;
            const room = Math.max(0, asked * REST.room - tired);
            const takes = left === 0 && room < asked * REST.from ? 0 : Math.min(more, room);
            const calmAt = time + left + takes;
            const until = calmAt + (isDeadly && takes > 0 ? DEATH_WAITS * TICK_RATE : 0);
            const size = getSize(content, target);
            const folds =
                getWeight(kind, 'folds') *
                (isBoss(content, target)
                    ? 0
                    : isSteadfast(content, target)
                      ? HEAVY_SHARE.flinch
                      : 1);
            all.set(target.id, {
                ...{ from: time, calmAt, until, kind, heading },
                trembles: getWeight(kind, 'trembles') * share * Math.sqrt(size),
                place: before?.place,
                was: before?.was,
                offset: before?.offset ?? NOTHING,
                fold: before?.fold ?? NOTHING,
                bent: { x: Math.cos(heading) * folds, y: Math.sin(heading) * folds },
                recovers: hitFeel[kind].recovers.value,
                tired: tired + takes,
                updatedAt: time,
            });
            return until;
        },

        /** They have died, so nothing has to be waited for any more. Returns when what killed them lets go. */
        release(id: number, time: number): number {
            const one = all.get(id);
            if (!one) return time;
            one.until = Math.max(time, Math.min(one.until, one.calmAt));
            return one.until;
        },

        /** What held them last, which is remembered for longer than the server takes to say that they died of it. */
        lastOf: (id: number): Pick<Strike, 'kind' | 'heading'> | undefined => all.get(id),

        /** When whoever is held is let go. Undefined for someone who isn't. */
        untilOf(id: number, time: number): number | undefined {
            const one = all.get(id);
            return one && one.until > time ? one.until : undefined;
        },

        /** Where someone is drawn whom the picture would have there. Call once per frame for everyone. */
        place(actor: Actor, there: Vec2, time: number): Vec2 {
            const one = all.get(actor.id);
            if (!one) return there;
            const { was } = one;
            const isElsewhere = was && Math.hypot(there.x - was.x, there.y - was.y) > JUMP;
            if (isElsewhere || Math.abs(time - one.updatedAt) > ELSEWHERE) {
                all.delete(actor.id);
                return there;
            }
            pass(one, time);
            one.was = { ...there };
            const isFree =
                isBoss(content, actor) ||
                getActorDef(content, actor).fixed === true ||
                getCarriesNow(content, actor) !== undefined ||
                actor.carriedBy !== undefined ||
                actor.ridesOn !== undefined;
            if (time < one.until && !isFree) {
                one.place ??= { x: there.x + one.offset.at.x, y: there.y + one.offset.at.y };
                const [x, y] = [one.place.x - there.x, one.place.y - there.y];
                const far = Math.hypot(x, y);
                const share = far > FURTHEST ? FURTHEST / far : 1;
                one.offset = { at: { x: x * share, y: y * share }, speed: { x: 0, y: 0 } };
                one.place = { x: there.x + one.offset.at.x, y: there.y + one.offset.at.y };
                return one.place;
            }
            one.place = undefined;
            const { at, speed } = one.offset;
            const isBack = isNear(at) && Math.hypot(speed.x, speed.y) < LEAST;
            if (isBack) one.offset = NOTHING;
            const isDone = isBack && isNear(one.fold.at) && one.tired === 0;
            if (isDone && time >= one.until) all.delete(actor.id);
            return isBack ? there : { x: there.x + at.x, y: there.y + at.y };
        },

        /** What is seen of them besides where they are, also of whoever isn't there any more. */
        viewOf(id: number, time: number): HeldView | undefined {
            const one = all.get(id);
            if (!one) return undefined;
            pass(one, time);
            const { from, calmAt, until, heading, trembles, fold } = one;
            const isHeld = time < until;
            const left = time < calmAt ? 1 - Math.max(0, time - from) / (calmAt - from) : 0;
            const aside = trembles * left * Math.cos(((time - from) / TREMBLES) * Math.PI * 2);
            return {
                isStill: isHeld && one.place !== undefined,
                ...(!isNear(fold.at) && { fold: fold.at }),
                ...(left > 0 && {
                    tremble: { x: Math.cos(heading) * aside, y: Math.sin(heading) * aside },
                }),
            };
        },

        /** Call once per frame. Whoever has just died is still seen for a moment. */
        forgetOld(time: number): void {
            for (const [id, { updatedAt }] of all)
                if (Math.abs(time - updatedAt) > ELSEWHERE) all.delete(id);
        },
    };
}
export type Holds = ReturnType<typeof createHolds>;
