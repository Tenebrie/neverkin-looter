import { getRadius } from '../../sim/actorStats.ts';
import { spreadFan } from '../../sim/area.ts';
import { TICK_RATE, toTicks } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import type { Ground } from '../../sim/ground.ts';
import type { EffectStyle, EffectView, Flight, FlightView } from '../render/renderer.ts';
import { EFFECT_FLIGHTS, END_SECONDS, isFlyingStyle, SPENT_SECONDS } from '../render/renderer.ts';
import { getEffectSeconds } from '../render/three/skillEffects.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';
import type { NewEffect } from './eventEffects.ts';
import { getDrift } from './drift.ts';
import { describeEventEffects } from './eventEffects.ts';
import type { RecentHits } from './recentHits.ts';
import { FULL_CIRCLE } from './skillVfx.ts';

/** How close to someone something has to be to have hit them. Large bodies and late news count. */
const LANDING_REACH = 1.8;
/** The same ahead of it, in metres: we may hear of a hit a moment before what we see gets there. */
const LANDING_AHEAD = 3;

/** What flies ends at a body this part of its radius from its middle, as bodies fill most of that. */
const INSIDE = 0.8;

/** The last part of its way on which something goes out that hits nobody. It hits until the end, but nothing is seen past that. Trails
 * go by it too, see `trailRibbons.ts`. */
const GOES_OUT = 0.25;
/** How large the sparks are where something flies into a wall. */
const WALL_IMPACT = 0.5;

/** Those that set off at the same moment in an effect that flies. */
interface Wave {
    /** Which way each of them flies, from left to right, and how far it gets before a wall stops it. */
    ways: readonly { heading: number; stop: number }[];
}
/** When something flies into a wall, as a part of its effect's time, and what that looks like. */
interface Crash {
    progress: number;
    effect: NewEffect;
}
type Playing = NewEffect & {
    /** Those that have set off so far, the first first. */
    waves?: readonly Wave[];
    /** No more of them set off, as their user was stopped. */
    isCutShort?: boolean;
    /** The first comes first. */
    crashes?: readonly Crash[];
    id: number;
    startedAt: number;
    ticks: number;
    /** Set once we know whom it flies into: when it is there, how far along its way that is, and how far it was seen. */
    landed?: { at: number; part: number; shown: number };
};

const findFlight = (style: EffectStyle): Flight | 'atOnce' | undefined => {
    const flight = (EFFECT_FLIGHTS as Partial<Record<EffectStyle, Flight | 'atOnce' | 'thrown'>>)[
        style
    ];
    // What is thrown comes with a warning, see `warnings.ts`.
    return flight === 'thrown' ? undefined : flight;
};

/** The part of its time that something takes to fly to the end of its radius. */
const getFlightTime = (style: EffectStyle): number => {
    const flight = findFlight(style);
    return flight && flight !== 'atOnce' ? flight.takes : 1;
};

/** What flies in an effect, and what has only just ended. Nothing once all of it has been gone for a while. */
function listFlights(effect: Playing, time: number): FlightView[] {
    const { style, radius, waves = [], startedAt, ticks, landed } = effect;
    const { momentum } = effect;
    const flight = findFlight(style);
    if (!flight || flight === 'atOnce') return [];
    const { takes, abreast = 1, starts = [0] } = flight;
    const pace = radius / ((takes * ticks) / TICK_RATE);
    /** Something this part of the way along, which ends after so many metres at the latest. */
    const place = (part: number, stop: number) => {
        if (!momentum) return { part };
        const home = Math.max(0.1, Math.min(stop, momentum.target ?? stop));
        return { part, drift: getDrift(momentum.sideways, { flown: part * radius, home, pace }) };
    };
    return waves.flatMap(({ ways }, wave) => {
        const start = starts[wave] ?? 0;
        return ways.flatMap(({ heading, stop }, way) => {
            const one = { index: wave * abreast + way, heading };
            const part = ((time - startedAt) / ticks - start) / takes;
            if (part < 0) return [];
            const own = {
                at: startedAt + (start + (stop / radius) * takes) * ticks,
                // What bursts at the end of its range does so at once, as if it had hit someone.
                how: stop < radius || effect.isHeavy ? ('landed' as const) : ('spent' as const),
                ...{ part: stop / radius, shown: stop / radius },
            };
            const end = landed ? { ...landed, how: 'landed' as const } : own;
            const seconds = (time - end.at) / TICK_RATE;
            if (seconds >= END_SECONDS) return [];
            const { how, part: at } = end;
            if (how === 'spent') {
                const out = (Math.min(1, part) - (1 - GOES_OUT)) / GOES_OUT;
                if (out <= 0) return [{ ...one, ...place(part, stop) }];
                const gone = out * SPENT_SECONDS + Math.max(0, seconds);
                return [
                    {
                        ...one,
                        ...place(Math.min(1, part), stop),
                        ended: { seconds: gone, how, part: at },
                    },
                ];
            }
            if (seconds < 0) return [{ ...one, ...place(part, stop) }];
            return [{ ...one, ...place(end.shown, stop), ended: { seconds, how, part: at } }];
        });
    });
}

/** Effects that an event sets off, and that then play out by themselves. */
export function createOneOffEffects(
    content: Content,
    hits: RecentHits,
    createEffectId: () => number,
    findStop: Ground['findStop'],
) {
    let playing: Playing[] = [];

    const play = (effect: NewEffect, time: number) => {
        const ticks = toTicks(getEffectSeconds(effect.style));
        const one: Playing = { ...effect, id: createEffectId(), startedAt: time, ticks };
        const flight = findFlight(effect.style);
        if (flight === 'atOnce') {
            const { ways, crashes } = meetWalls(effect, effect.facing, { takes: 0 });
            Object.assign(one, { radius: ways[0]?.stop ?? effect.radius, crashes });
        } else if (flight) setOff(one, flight, effect.facing);
        playing.push(one);
    };

    /** Lets the next wave of an effect fly, this way. */
    const setOff = (effect: Playing, flight: Flight, facing: number | undefined) => {
        const { waves = [], crashes = [] } = effect;
        const met = meetWalls(effect, facing, flight, flight.starts?.[waves.length]);
        effect.waves = [...waves, { ways: met.ways }];
        effect.crashes = [...crashes, ...met.crashes].sort((a, b) => a.progress - b.progress);
    };

    /**
     * Whatever comes one after another goes where its user faces as it sets off, as they may turn in between. Whoever is
     * stopped meanwhile lets go of no more.
     */
    const setOffDue = (effect: Playing, actors: ActorsById, time: number) => {
        const flight = findFlight(effect.style);
        if (!flight || flight === 'atOnce') return;
        const { starts = [0] } = flight;
        const progress = getProgress(effect.startedAt, effect.ticks, time);
        while ((starts[effect.waves?.length ?? 0] ?? Infinity) <= progress && !effect.isCutShort) {
            const user = effect.user === undefined ? undefined : actors.get(effect.user);
            if (user?.action?.executed) setOff(effect, flight, user.facing);
            else effect.isCutShort = true;
        }
    };

    /** Where those end at walls that set off side by side at a part of their effect's time. */
    const meetWalls = (
        effect: NewEffect,
        facing = 0,
        { takes, abreast = 1 }: Flight,
        start = 0,
    ): Wave & { crashes: Crash[] } => {
        const { position, arc = 0, radius, theme, look, madeOf } = effect;
        const ways = spreadFan(facing, { shots: abreast, arc }).map((heading) => {
            const end = {
                x: position.x + Math.cos(heading) * radius,
                y: position.y + Math.sin(heading) * radius,
            };
            const at = findStop(position, end);
            const free = at === end ? radius : Math.hypot(at.x - position.x, at.y - position.y);
            return { heading, at, stop: Math.min(radius, free) };
        });
        const crashes = ways
            .filter(({ stop }) => stop < radius)
            .map(({ heading, at, stop }) => ({
                progress: start + (stop / radius) * takes,
                effect: {
                    ...{ style: 'impact' as const, theme, position: at, radius: WALL_IMPACT },
                    // Sparks come back from the wall.
                    facing: heading + Math.PI,
                    ...(look && { look }),
                    ...(madeOf && { madeOf }),
                },
            }))
            .sort((a, b) => a.progress - b.progress);
        return { ways, crashes };
    };

    /** Shows what has flown into a wall since the last time. */
    const crash = (effect: Playing, time: number): void => {
        const { crashes = [], startedAt, ticks } = effect;
        const progress = getProgress(startedAt, ticks, time);
        const due = crashes.filter((one) => one.progress <= progress);
        for (const one of due) play(one.effect, startedAt + one.progress * ticks);
        if (due.length > 0) effect.crashes = crashes.slice(due.length);
    };

    /** If whoever it follows is gone, it stays where they were last seen. */
    const follow = (effect: Playing, actors: ActorsById, time: number) => {
        if (!effect.follow || time - effect.startedAt > effect.follow.ticks) return;
        const at = actors.get(effect.follow.actor)?.position;
        if (!at) return;
        const { x, y } = effect.follow.offset ?? { x: 0, y: 0 };
        effect.position = { x: at.x + x, y: at.y + y };
    };

    /**
     * Ends as many as `shots` that flew into someone, and returns the first. Their attacker may have hit them with
     * something else, elsewhere.
     */
    const land = (
        { source, target }: EventOf<'hit'> | EventOf<'heal'>,
        shots: number,
        actors: ActorsById,
        time: number,
    ): Playing | undefined => {
        const hit = actors.get(target);
        if (!hit) return undefined;
        const at = hit.position;
        /** From there on it would be inside of them. */
        const surface = getRadius(content, hit) * INSIDE;
        /**
         * How far along the way it flew they are, and how far from it. They may be behind it by now: our own flies
         * ahead of the server, and news of what it hit takes a while. Undefined if they are too far ahead, or it has
         * already landed or ended.
         */
        const measure = (effect: Playing) => {
            const { position, facing = 0, radius } = effect;
            const takes = getFlightTime(effect.style);
            const flight = listFlights(effect, time)[0];
            // It still hits while it goes out.
            const isOver = flight?.ended && (flight.ended.how === 'landed' || flight.part >= 1);
            if (!flight || isOver || effect.landed) return undefined;
            const [x, y] = [at.x - position.x, at.y - position.y];
            const along = x * Math.cos(facing) + y * Math.sin(facing);
            if (along < -LANDING_REACH || along > radius * flight.part + LANDING_AHEAD)
                return undefined;
            const miss = Math.abs(x * Math.sin(facing) - y * Math.cos(facing));
            const part = Math.min(1, Math.max(0, (along - surface) / radius));
            // It flies the rest of the way if it isn't there yet.
            const left = Math.max(0, part - flight.part) * takes * effect.ticks;
            const landed = { at: time + left, part, shown: Math.max(part, flight.part) };
            return { effect, miss, landed, aim: { at: target, away: Math.max(0, along) } };
        };
        // The one that went straightest at them, as others of a fan fly on beside it, and of those the first.
        const straightest = playing
            .flatMap((effect) => (effect.landsFor === source ? (measure(effect) ?? []) : []))
            .filter(({ miss }) => miss < LANDING_REACH)
            .sort((a, b) => a.miss - b.miss)
            .slice(0, shots);
        for (const { effect, landed, aim } of straightest) {
            Object.assign(effect, { landed, aim });
            // Whatever was behind them.
            effect.crashes = [];
        }
        return straightest[0]?.effect;
    };

    return {
        record(event: SimEvent, actors: ActorsById, time: number): void {
            // Lightning and the like come from nothing that flew.
            const landed =
                (event.type === 'hit' && !event.cause) || event.type === 'heal'
                    ? land(event, event.type === 'hit' ? (event.shots ?? 1) : 1, actors, time)
                    : undefined;
            for (const effect of describeEventEffects(content, event, actors, hits, landed))
                play(effect, time);
        },

        view(actors: ActorsById, time: number): EffectView[] {
            const flown = playing;
            playing = [];
            for (const effect of flown) {
                setOffDue(effect, actors, time);
                crash(effect, time);
            }
            playing = [...flown, ...playing].filter(
                (effect) =>
                    getProgress(effect.startedAt, effect.ticks, time) < 1 ||
                    listFlights(effect, time).length > 0,
            );
            return playing.flatMap((effect) => {
                follow(effect, actors, time);
                const { id, style, theme, position, radius, startedAt, ticks } = effect;
                const { facing = 0, arc = FULL_CIRCLE, origin, height, user } = effect;
                const { edge, look, isLeft, madeOf, isHeavy, ribbons, aim, struck, width } = effect;
                const { strength } = effect;
                const flights = isFlyingStyle(style) ? listFlights(effect, time) : undefined;
                if (flights?.length === 0) return [];
                const from = {
                    ...(look && { look }),
                    ...(madeOf && { madeOf }),
                    ...(isHeavy && { isHeavy }),
                    ...(strength !== undefined && { strength }),
                    ...(ribbons && { ribbons }),
                    ...(origin && { origin }),
                    ...(height && { height }),
                    ...(flights && { flights }),
                    ...(edge !== undefined && { edge }),
                    ...(user !== undefined && { user }),
                    ...(isLeft && { isLeft }),
                    ...(width !== undefined && { width }),
                    ...(aim && { aim }),
                    ...(struck !== undefined && { struck }),
                    ...(effect.follow && { follows: effect.follow.actor }),
                };
                const progress = Math.min(1, getProgress(startedAt, ticks, time));
                return { id, style, theme, position, facing, radius, arc, progress, ...from };
            });
        },
    };
}
