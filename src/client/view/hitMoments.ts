import { getRadius } from '../../sim/actorStats.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef, getSkillDef, isPlayer } from '../../sim/content.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import { getCarriesNow, getUsedArea } from '../../sim/skills.ts';
import type { Tie } from '../../sim/ties.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import { hitFeel } from '../hitFeel.ts';
import type { SweepView } from '../render/renderer.ts';
import {
    getPartAt,
    getRollSeconds,
    getSecondsUntil,
    getThrustAt,
    WHOLE_TURN,
} from '../render/three/sweeps.ts';
import type { Frame } from '../session.ts';
import { getRealKnockPart } from './knockLeads.ts';
import type { SharingNet } from './sharingNets.ts';
import { findSharedWay, findSharingNets } from './sharingNets.ts';
import { getSkillVfx } from './skillVfx.ts';

/** No hit waits for longer than this, in seconds. */
const LONGEST = 0.15;
/** Less than this many ticks isn't worth waiting for. */
const LEAST = 0.5;
/** Hits come in the same moment as the attack that they are of, give or take this many ticks. */
const TOGETHER = 1;
/** A body is met this part of its radius before its middle. */
const SURFACE = 0.8;
/** Someone walks no faster than this part of their usual speed, so whatever is faster pushes them. */
const FASTEST = 1.3;
/** An effect this close to the middle of someone is about them, in metres. */
const ON_THEM = 0.2;
/** Ticks after which about a third is left of how far someone was held back. */
const CATCHES_UP = 3;
/** Ticks that the server may be ahead of us with a hit of ours, if there is no lag. */
const AHEAD = 3;
/** Ticks that a hit of ours is remembered until the server has it as well: longer than any lag that one can play with. */
const CONFIRMED = 40;
/** Time that jumps further than this, in ticks, means another world, or that nobody looked for long. */
const JUMP = 30;

/** See `Renderer.getSweep`. Undefined if it doesn't, or nobody can tell. */
export type FindSweep = (actor: number, isLeft: boolean, facing: number) => SweepView | undefined;

type Landing = EventOf<'hit'> | EventOf<'evade'>;

/** An attack that has just been shown, whose blade is on its way. */
interface Swing {
    user: number;
    at: number;
    /** How it gets to someone. */
    reach: (target: Actor) => Reaching;
}

interface Reaching {
    /** After how many seconds it is there, by how a blade is drawn. */
    seconds: number;
    /** The weapon itself may be faster: in how many seconds it is there, once it has passed them. */
    findSooner?: (findSweep: FindSweep) => number | undefined;
}

/** Someone whose hits are still to be shown, though the rules may have had them already. */
interface Held {
    /** Hits that the rules had and that are about to be told, in the order in which they come, and until when. */
    coming: { event: SimEvent; until: number; isOurs: boolean }[];
    /** What waits for the blade, with whatever came of it, such as their death. */
    waiting: { event: SimEvent; due: number; by: Reaching[] }[];
    /** As they were last shown before any of it. */
    before: Actor;
    /** Where the rules had them in the last frame. */
    was: Vec2;
    /** How far they are kept from where a push has them already. */
    back: Vec2;
}

/** What each event is about that waits together with a hit. */
const findStruck = (event: SimEvent): number | undefined => {
    if (event.type === 'hit' || event.type === 'evade') return event.target;
    return event.type === 'death' || event.type === 'shatter' ? event.actor : undefined;
};
/** Whether a hit is one that our own client may show before the server tells of it. */
const isForeseeable = ({ source, unforeseen, cause }: EventOf<'hit'>, self: number): boolean =>
    source === self && !unforeseen && cause === undefined;
const getLost = ({ event }: { event: SimEvent }) =>
    event.type === 'hit'
        ? { health: event.amount - (event.shielded ?? 0), barrier: event.shielded ?? 0 }
        : { health: 0, barrier: 0 };

/**
 * Decides when a hit is shown: as the blade gets to whom it hits. The rules hit everyone in an area at once, so all that
 * is about time goes through here before anyone sees or hears of it. Events of a hit come later, and until then whoever
 * was hit looks as before: as healthy, alive, without what it gives them, at what they were doing, and where they stood. Everything else just takes
 * the frame that comes out, and needn't know.
 *
 * Players feel at once what hits them.
 */
export function createHitMoments(content: Content) {
    const held = new Map<number, Held>();
    let swings: Swing[] = [];
    /** Everyone as last shown, and where the rules had them. */
    let last = new Map<number, { shown: Actor; real: Vec2 }>();
    let lastTime = 0;
    let lastTies = new Set<number>();
    /** Knocks that the actors have come to, as those are held back elsewhere, see `knockLeads.ts`. */
    /** Hits of ours that were told of before the rules had them. */
    let foreseen: { target: number; at: number }[] = [];
    let knocks: { target: number; by: Vec2; tick: number }[] = [];

    const describeSwing = (
        event: EventOf<'skill'>,
        user: Actor | undefined,
        time: number,
        findSweep: FindSweep,
    ): Swing | undefined => {
        const { actor, kind, skill, position, facing, hand, fan } = event;
        const { cast } = getSkillVfx(content, skill, kind, '', user, hand);
        if (fan || (cast !== 'slash' && cast !== 'thrust')) return undefined;
        const { range, arc = 0 } = getUsedArea(content, event);
        const locate = (target: Actor) => {
            const [x, y] = [target.position.x - position.x, target.position.y - position.y];
            const angle = Math.atan2(y, x) - facing;
            return {
                away: Math.max(0, Math.hypot(x, y) - getRadius(content, target) * SURFACE),
                aside: Math.atan2(Math.sin(angle), Math.cos(angle)),
            };
        };
        if (cast === 'slash') {
            const sweep = findSweep(actor, hand === 1, facing);
            if (!sweep || arc <= 0) return undefined;
            const { way } = sweep;
            const reach = (target: Actor): Reaching => {
                const { away, aside } = locate(target);
                const part = getPartAt(aside, way, arc);
                const rolls = getRollSeconds(away, range);
                const seconds = getSecondsUntil(part) + rolls;
                if (arc >= WHOLE_TURN) return { seconds };
                return {
                    seconds,
                    findSooner(findNow) {
                        const now = findNow(actor, hand === 1, facing);
                        if (now?.points === undefined || now.way !== way) return undefined;
                        return getPartAt(now.points - facing, way, arc) >= part ? rolls : undefined;
                    },
                };
            };
            return { user: actor, at: time, reach };
        }
        const carries = user && getCarriesNow(content, user);
        const { values = {} } = getSkillDef(content, skill);
        return {
            ...{ user: actor, at: time },
            reach(target) {
                const { away } = locate(target);
                if (carries?.by !== 'dash') return { seconds: getThrustAt(away / range) };
                // The weapon goes ahead of whoever dashes, and gets to the end of the lane as they stop.
                const step = 1 / TICK_RATE;
                let [gone, seconds] = [0, 0];
                const runs = (upTo: number) => {
                    let far = 0;
                    for (let at = step / 2; at < upTo; at += step)
                        far += Math.max(0, carries.speed(at, values)) * step;
                    return far;
                };
                const ahead = Math.max(0, range - runs(carries.step?.seconds ?? LONGEST));
                while (seconds < LONGEST && ahead + gone < away) {
                    gone += Math.max(0, carries.speed(seconds + step / 2, values)) * step;
                    seconds += step;
                }
                return { seconds };
            },
        };
    };

    /** What brings a hit to someone. Of several weapons at once, the first to get there counts. */
    const findReaching = ({ source }: Landing, target: Actor, time: number): Reaching[] =>
        swings.flatMap(({ user, at, reach }) =>
            user === source && Math.abs(time - at) <= TOGETHER ? [reach(target)] : [],
        );
    const getTicks = (event: SimEvent, seconds: readonly number[]): number => {
        if (seconds.length === 0) return 0;
        const kind = (event.type === 'hit' ? event.attack : undefined) ?? 'light';
        const waits = Math.min(...seconds) * hitFeel[kind].follows.value;
        return Math.min(LONGEST, waits) * TICK_RATE;
    };
    /** Has hits come sooner that a weapon has got to already, with whatever comes of them. */
    const hurry = ({ waiting }: Held, time: number, findSweep: FindSweep) => {
        for (const { event, due, by } of waiting) {
            const sooner = by.flatMap(({ findSooner }) => findSooner?.(findSweep) ?? []);
            const at = sooner.length > 0 ? time + getTicks(event, sooner) : due;
            if (at >= due) continue;
            for (const other of waiting) if (other.due === due) other.due = at;
        }
    };

    const hold = (id: number): Held | undefined => {
        const known = last.get(id);
        const one =
            held.get(id) ??
            (known && {
                ...{ coming: [], waiting: [], before: known.shown },
                ...{ was: known.real, back: { x: 0, y: 0 } },
            });
        if (one) held.set(id, one);
        return one;
    };

    /** A hit that the rules had is told of now, by the server or as we foresaw it. */
    const meet = (event: EventOf<'hit'>, one: Held | undefined, self: number, time: number) => {
        const { coming = [] } = one ?? {};
        const same = coming.findIndex((other) => other.event === event);
        const isOurs = isForeseeable(event, self);
        const index = same < 0 && isOurs ? coming.findIndex((other) => other.isOurs) : same;
        if (index >= 0) coming.splice(index, 1);
        else if (isOurs) foreseen.push({ target: event.target, at: time });
    };

    /** Whom an effect is shown on that a hit brings along, if they still wait for that. */
    const findShownOn = (event: SimEvent): number | undefined => {
        if (event.type !== 'explosion') return undefined;
        const { x, y } = event.position;
        for (const [id, { waiting, was }] of held)
            if (waiting.length > 0 && Math.hypot(was.x - x, was.y - y) < ON_THEM) return id;
        return undefined;
    };

    const isHeldUp = ({ coming, waiting }: Held) => coming.length + waiting.length > 0;

    /** How far knocks have moved someone since the last frame. */
    const getKnocked = (id: number, time: number): Vec2 => {
        const by = { x: 0, y: 0 };
        for (const knock of knocks) {
            if (knock.target !== id) continue;
            const part =
                getRealKnockPart(time - knock.tick) - getRealKnockPart(lastTime - knock.tick);
            by.x += knock.by.x * part;
            by.y += knock.by.y * part;
        }
        return by;
    };

    /** Someone as they look until the blade is there. Without an actor, the rules have taken them away already. */
    const showHeld = (id: number, one: Held, actor: Actor | undefined, time: number): Actor => {
        const ticks = Math.max(0, time - lastTime);
        const { before, back } = one;
        const real = actor ?? { ...before, position: one.was, health: 0, barrier: 0 };
        const isWaiting = isHeldUp(one);
        const dashes = getCarriesNow(content, before) !== undefined;
        if (isWaiting && !dashes) {
            const knocked = getKnocked(id, time);
            const x = real.position.x - one.was.x - knocked.x;
            const y = real.position.y - one.was.y - knocked.y;
            const far = Math.hypot(x, y);
            const walks = (getActorDef(content, before).moveSpeed * FASTEST * ticks) / TICK_RATE;
            if (far > walks) {
                back.x -= x * (1 - walks / far);
                back.y -= y * (1 - walks / far);
            }
        } else if (!isWaiting) {
            const left = Math.exp(-ticks / CATCHES_UP);
            back.x *= left;
            back.y *= left;
        }
        one.was = { ...real.position };
        const position = { x: real.position.x + back.x, y: real.position.y + back.y };
        if (!isWaiting) return { ...real, position };

        const lost = { health: 0, barrier: 0 };
        for (const each of [...one.coming, ...one.waiting]) {
            const { health, barrier } = getLost(each);
            lost.health += health;
            lost.barrier += barrier;
        }
        // Never more than they had, as the rules may not have had our own hits yet.
        const barrier = Math.min(before.barrier ?? 0, (real.barrier ?? 0) + lost.barrier);
        const isStopped = [...one.coming, ...one.waiting].some(
            ({ event }) => event.type === 'hit' && event.reels !== undefined,
        );
        const isBrokenOff =
            isStopped && before.action && real.action?.skill !== before.action.skill;
        if (isBrokenOff && before.action) {
            const { action } = before;
            const windup = getSkillDef(content, action.skill).windup * TICK_RATE;
            const most = action.executed ? Infinity : Math.max(action.elapsed, windup - 1);
            const elapsed = Math.min(most, action.elapsed + ticks);
            one.before = { ...before, action: { ...action, elapsed } };
        }
        return {
            ...real,
            position,
            // What the hit gives them has a mark of its own.
            buffs: before.buffs,
            health: Math.max(
                Math.min(1, before.health),
                Math.min(before.health, real.health + lost.health),
            ),
            ...(before.barrier !== undefined && { barrier }),
            ...((isBrokenOff || !actor) && { action: one.before.action }),
        };
    };

    return {
        /** Call once for every frame of a session. Returns it as it is to be seen and heard. `self` is our own player. */
        follow(frame: Frame, self: number, findSweep: FindSweep = () => undefined): Frame {
            const { time, actors, events, arrived } = frame;
            const present = new Map(actors.map((actor) => [actor.id, actor]));
            if (Math.abs(time - lastTime) > JUMP) {
                held.clear();
                [swings, knocks, foreseen, last] = [[], [], [], new Map<number, never>()];
            }
            const isAboutMonster = (id: number) => {
                const target = present.get(id) ?? last.get(id)?.shown;
                return target !== undefined && !isPlayer(content, target);
            };

            for (const { tick, event } of arrived) {
                if (event.type !== 'hit' || !isAboutMonster(event.target)) continue;
                const { target, knock } = event;
                if (knock) knocks.push({ target, by: knock, tick });
                const isOurs = isForeseeable(event, self);
                const index = isOurs ? foreseen.findIndex((one) => one.target === target) : -1;
                // The actors show it already, a moment before it is told. Of most of ours, we were told before.
                if (index >= 0) foreseen.splice(index, 1);
                else {
                    const until = tick + (isOurs ? AHEAD : 0);
                    hold(target)?.coming.push({ event, until, isOurs });
                }
            }
            foreseen = foreseen.filter(({ at }) => time - at < CONFIRMED);
            for (const { coming, waiting } of held.values()) {
                // Those that were told of come next, and the rest never do.
                const told = coming.filter(
                    ({ event, until }) => events.includes(event) || until > time,
                );
                coming.splice(0, coming.length, ...told);
                waiting.sort((a, b) => a.due - b.due);
            }

            const due: SimEvent[] = [];
            for (const one of held.values()) {
                hurry(one, time, findSweep);
                due.push(
                    ...one.waiting.filter((each) => each.due <= time).map(({ event }) => event),
                );
                one.waiting = one.waiting.filter((each) => each.due > time);
            }
            swings = swings.filter(({ at }) => Math.abs(time - at) <= TOGETHER);
            let nets: SharingNet[] | undefined;
            /** A shared hit runs to them once the blade has got to whoever it is on. */
            const getSharedTicks = (event: EventOf<'hit'>, from: number): number => {
                nets ??= findSharingNets(content, actors);
                const struck = present.get(from) ?? last.get(from)?.shown;
                const { seconds = 0 } = findSharedWay(nets, struck, event.target) ?? {};
                const dues = (held.get(from)?.waiting ?? []).flatMap((one) =>
                    one.event.type === 'hit' && one.event.source === event.source ? one.due : [],
                );
                return Math.max(0, ...dues.map((due) => due - time)) + seconds * TICK_RATE;
            };
            for (const event of events) {
                if (event.type === 'skill') {
                    const user = present.get(event.actor);
                    const swing = describeSwing(event, user, time, findSweep);
                    if (swing) swings.push(swing);
                }
                const id = findStruck(event) ?? findShownOn(event);
                const target =
                    id === undefined ? undefined : (present.get(id) ?? last.get(id)?.shown);
                if (id === undefined || !target || isPlayer(content, target)) {
                    due.push(event);
                    continue;
                }
                const isOwnHit = (event.type === 'hit' && !event.cause) || event.type === 'evade';
                const by = isOwnHit ? findReaching(event, target, time) : [];
                const wait =
                    event.type === 'hit' && event.from !== undefined
                        ? getSharedTicks(event, event.from)
                        : getTicks(
                              event,
                              by.map(({ seconds }) => seconds),
                          );
                const before = held.get(id);
                if (event.type === 'hit') meet(event, before, self, time);
                // Whatever else happens to them comes after what they wait for.
                const latest = Math.max(...(before?.waiting.map((one) => one.due) ?? []), 0);
                const at = Math.max(isOwnHit ? 0 : latest, wait > LEAST ? time + wait : 0);
                if (at > time) hold(id)?.waiting.push({ event, due: at, by });
                if (at <= time || !held.has(id)) due.push(event);
            }

            const shown = actors.map((actor) => {
                const one = held.get(actor.id);
                return one ? showHeld(actor.id, one, actor, time) : actor;
            });
            for (const [id, one] of held) {
                if (!present.has(id) && isHeldUp(one))
                    shown.push(showHeld(id, one, undefined, time));
                const isBack = Math.hypot(one.back.x, one.back.y) < 0.005;
                if (!isHeldUp(one) && (isBack || !present.has(id))) held.delete(id);
            }
            last = new Map(
                shown.map((actor) => [
                    actor.id,
                    { shown: actor, real: present.get(actor.id)?.position ?? actor.position },
                ]),
            );
            lastTime = time;
            // What a hit ties to them, such as a ribbon, comes along with it.
            const isNew = (tie: Tie) =>
                !lastTies.has(tie.id) &&
                [tie.from, tie.to].some((end) => {
                    const one = 'actor' in end ? held.get(end.actor) : undefined;
                    return one && isHeldUp(one);
                });
            const ties = frame.ties.filter((tie) => !isNew(tie));
            lastTies = new Set(ties.map(({ id }) => id));
            knocks = knocks.filter(({ tick }) => getRealKnockPart(time - tick) < 1);
            return { ...frame, actors: shown, events: due, ties };
        },
    };
}
export type HitMoments = ReturnType<typeof createHitMoments>;
