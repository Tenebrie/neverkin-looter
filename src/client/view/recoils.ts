import { isHeavy } from '../../sim/actorStats.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { AttackKind, Content } from '../../sim/content.ts';
import { getActorDef, isPlayer } from '../../sim/content.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import type { FeelName } from '../hitFeel.ts';
import { hitFeel } from '../hitFeel.ts';
import type { RecoilView } from '../render/renderer.ts';
import type { ActorsById } from './actorsById.ts';

/** How much of it is left for someone heavy. */
export const HEAVY_SHARE = { giveWay: 0.35, flinch: 0.5 };
/** Whether someone is too heavy to be knocked about like others. */
export const isSteadfast = (content: Content, actor: Actor): boolean =>
    isHeavy(content, actor) || getActorDef(content, actor).stamina !== undefined;

/** Many hits at once push no further than this many alone. */
const MOST = 1.6;
/** A push has all but gone after this many times the time that it takes to get furthest. */
const GONE_AFTER = 4.7;
/** Below this, nobody could see it. */
const LEAST = 0.001;

/** How far whoever reels hangs out of their pose, at least and from the longest, as `flinch` counts it. */
const HANGS = { least: 0.75, more: 0.9, longest: 0.8 };
/** Seconds that they need to be upright again, just as they can walk again. */
const RISES = 0.16;
/** Seconds that they take to hang there, and how much they sway in it, and how quickly. */
const FALLS = 0.12;
const SWAY = { part: 0.22, seconds: 0.45 };
/** Ticks that a hit which we foresaw waits for the server's word on it. */
const WAITS = 24;

/**
 * Someone who reels hangs out of their pose until they recover, so that one sees when they are back. We show our own hits
 * before the server has them, so they hang there until the picture has come to the end of what the server says.
 */
interface Hang {
    toward: number;
    far: number;
    at: Vec2;
    speed: Vec2;
    /** Hits that were shown and that the picture hasn't come to yet, and when they stop reeling from each, if they do. */
    ahead: { shownAt: number; until?: number }[];
    /** How many the picture came to that are still to be shown, and when the last one was. */
    early: number;
    earlyAt: number;
    /** When they stop as the server says. */
    until: number;
    /** They stay as they are until then, as what hit them still holds them. */
    heldUntil: number;
}

/** Something that is knocked away and drawn back without swinging past, worked out exactly for any length of a frame. */
interface Push {
    at: Vec2;
    speed: Vec2;
    /** How quickly it is drawn back, per second. */
    pull: number;
}

/** Pushes `toward` a direction, so that one alone gets `far` before it returns, within so many `seconds`. */
export function push(
    before: Push | undefined,
    toward: number,
    { far, seconds }: { far: number; seconds: number },
): Push {
    const pull = GONE_AFTER / seconds;
    const { at, speed } = before ?? { at: { x: 0, y: 0 }, speed: { x: 0, y: 0 } };
    const kick = far * pull * Math.E;
    const [x, y] = [speed.x + Math.cos(toward) * kick, speed.y + Math.sin(toward) * kick];
    // What is out already takes from how fast it may still get.
    const room = Math.max(0, MOST - Math.hypot(at.x, at.y) / Math.max(far, LEAST));
    const held = Math.min(1, (kick * room) / Math.max(LEAST, Math.hypot(x, y)));
    return { at, speed: { x: x * held, y: y * held }, pull };
}

/** The same a moment later. */
export function settle({ at, speed, pull }: Push, seconds: number): Push {
    const left = Math.exp(-pull * seconds);
    const drawn = (from: number, fast: number): [number, number] => {
        const rush = fast + pull * from;
        return [(from + rush * seconds) * left, (fast - pull * rush * seconds) * left];
    };
    const [[x, fastX], [y, fastY]] = [drawn(at.x, speed.x), drawn(at.y, speed.y)];
    return { at: { x, y }, speed: { x: fastX, y: fastY }, pull };
}

/** A push that waits until what hit them lets go, for `push`. */
interface Waiting {
    at: number;
    toward: number;
    give: { far: number; seconds: number };
    flinch: { far: number; seconds: number };
}
/** Before any push. */
const REST: Push = { at: { x: 0, y: 0 }, speed: { x: 0, y: 0 }, pull: 1 };

const isOver = ({ at, speed }: Push) =>
    Math.hypot(at.x, at.y) < LEAST && Math.hypot(speed.x, speed.y) < LEAST;

/**
 * How bodies give way to hits, away from whoever hit them, and come back. Only the picture knows of it: they stay where
 * they are, so prediction and everyone else are as before. Players stay put, as they have to see where they stand.
 */
export function createRecoils(content: Content) {
    const all = new Map<
        number,
        { give: Push; flinch: Push; updatedAt: number; waiting?: readonly Waiting[] }
    >();
    const hangs = new Map<number, Hang>();
    const seenAt = new Map<number, number>();
    const STILL = { x: 0, y: 0 };
    const getFar = (seconds: number) =>
        seconds > 0 ? HANGS.least + HANGS.more * Math.min(1, seconds / HANGS.longest) : 0;
    const getHang = (id: number): Hang => {
        const hang = hangs.get(id) ?? {
            ...{ toward: 0, far: 0, at: STILL, speed: STILL },
            ...{ ahead: [], early: 0, earlyAt: -Infinity, until: -Infinity, heldUntil: -Infinity },
        };
        hangs.set(id, hang);
        return hang;
    };
    /** Moves them towards how they hang by now. Undefined once they stand. */
    const updateHang = (id: number, time: number, seconds: number): Vec2 | undefined => {
        const hang = hangs.get(id);
        if (!hang) return undefined;
        // Some that we foresaw never come.
        hang.ahead = hang.ahead.filter(
            ({ shownAt, until = shownAt }) => time <= until + WAITS && time >= shownAt,
        );
        if (Math.abs(time - hang.earlyAt) > WAITS) hang.early = 0;
        if (time < hang.heldUntil) return hang.at;
        const isAwaited = hang.ahead.some(({ until }) => until !== undefined);
        const isDown = isAwaited || time < hang.until - RISES * TICK_RATE;
        const { toward, far } = hang;
        const aside = SWAY.part * Math.sin(((time / TICK_RATE) * Math.PI * 2) / SWAY.seconds);
        const goal = isDown
            ? {
                  x: far * (Math.cos(toward) - Math.sin(toward) * aside),
                  y: far * (Math.sin(toward) + Math.cos(toward) * aside),
              }
            : STILL;
        const from = { x: hang.at.x - goal.x, y: hang.at.y - goal.y };
        const pull = GONE_AFTER / (isDown ? FALLS : RISES);
        const { at, speed } = settle({ at: from, speed: hang.speed, pull }, seconds);
        hang.at = { x: at.x + goal.x, y: at.y + goal.y };
        hang.speed = speed;
        if (!isDown && isOver({ ...hang, pull })) {
            hang.far = 0;
            if (hang.ahead.length === 0 && hang.early === 0) hangs.delete(id);
            return undefined;
        }
        return hang.at;
    };
    return {
        /** A hit is shown that has them reel for so many seconds, or for none, once it lets go of them. */
        reel(
            target: number,
            toward: number,
            seconds: number,
            time: number,
            heldUntil = time,
        ): void {
            const hang = getHang(target);
            const until = seconds > 0 ? { until: time + seconds * TICK_RATE } : {};
            if (hang.early > 0) hang.early--;
            else hang.ahead.push({ shownAt: time, ...until });
            hang.toward = toward;
            hang.heldUntil = heldUntil;
            hang.far = Math.max(hang.far, getFar(seconds));
        },

        /** The picture has come to a hit of this tick, which the server says has them reel for so many seconds. */
        arrive(target: number, seconds: number, tick: number): void {
            const hang = getHang(target);
            if (hang.ahead.shift()) {
                // Also if we didn't foresee that it would be so hard.
                hang.far = Math.max(hang.far, getFar(seconds));
            } else {
                hang.early++;
                hang.earlyAt = tick;
            }
            if (seconds > 0) hang.until = Math.max(hang.until, tick + seconds * TICK_RATE);
        },

        /** A hit is shown, which pushes them once it lets go of them. */
        hit(
            target: number,
            toward: number,
            kind: AttackKind,
            actors: ActorsById,
            time: number,
            heldUntil = time,
        ) {
            const actor = actors.get(target);
            if (!actor || isPlayer(content, actor)) return;
            const feel = hitFeel[kind];
            const isHard = isSteadfast(content, actor);
            const before = all.get(target);
            const measure = (part: 'giveWay' | 'flinch', takes: FeelName) => ({
                far: feel[part].value * (isHard ? HEAVY_SHARE[part] : 1),
                seconds: feel[takes].value,
            });
            const [give, flinch] = [measure('giveWay', 'returns'), measure('flinch', 'recovers')];
            const { waiting = [] } = before ?? {};
            if (heldUntil > time) {
                all.set(target, {
                    ...(before ?? { give: REST, flinch: REST, updatedAt: time }),
                    waiting: [...waiting, { at: heldUntil, toward, give, flinch }],
                });
                return;
            }
            all.set(target, {
                give: push(before?.give, toward, give),
                flinch: push(before?.flinch, toward, flinch),
                updatedAt: before?.updatedAt ?? time,
                ...(waiting.length > 0 && { waiting }),
            });
        },

        /** Call once per frame for everyone. Undefined for whoever stands as they are. */
        update(id: number, time: number): RecoilView | undefined {
            const one = all.get(id);
            const since = Math.max(0, time - (seenAt.get(id) ?? time)) / TICK_RATE;
            seenAt.set(id, time);
            const hang = updateHang(id, time, since);
            if (!one) return hang && { give: STILL, flinch: hang };
            let { give, flinch, updatedAt } = one;
            const goOn = (until: number) => {
                const seconds = Math.max(0, until - updatedAt) / TICK_RATE;
                [give, flinch] = [settle(give, seconds), settle(flinch, seconds)];
                updatedAt = until;
            };
            const waiting = (one.waiting ?? []).filter((next) => {
                if (next.at > time) return true;
                // From the moment on that lets them go, which may be between two frames.
                goOn(Math.max(updatedAt, next.at));
                give = push(give, next.toward, next.give);
                flinch = push(flinch, next.toward, next.flinch);
                return false;
            });
            goOn(time);
            if (waiting.length === 0 && isOver(give) && isOver(flinch)) {
                all.delete(id);
                return hang && { give: STILL, flinch: hang };
            }
            all.set(id, { give, flinch, updatedAt: time, ...(waiting.length > 0 && { waiting }) });
            // Whichever is further, as a flinch on top would have them lie on the ground.
            const isHanging =
                hang && Math.hypot(hang.x, hang.y) > Math.hypot(flinch.at.x, flinch.at.y);
            return { give: give.at, flinch: isHanging ? hang : flinch.at };
        },

        forgetMissing(actors: ActorsById): void {
            for (const kept of [all, hangs, seenAt])
                for (const id of kept.keys()) if (!actors.has(id)) kept.delete(id);
        },
    };
}
export type Recoils = ReturnType<typeof createRecoils>;
