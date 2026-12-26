import { spreadFan } from '../../sim/area.ts';
import { toTicks } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import type { Ground } from '../../sim/ground.ts';
import type { EffectView } from '../render/renderer.ts';
import { EFFECT_FLIGHTS, EFFECT_SECONDS } from '../render/renderer.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';
import type { NewEffect } from './eventEffects.ts';
import { describeEventEffects } from './eventEffects.ts';
import type { RecentHits } from './recentHits.ts';
import { FULL_CIRCLE } from './skillVfx.ts';

/** How close to someone something has to be to have hit them. Large bodies and late news count. */
const LANDING_REACH = 1.8;

/** How large the sparks are where something flies into a wall. */
const WALL_IMPACT = 0.5;

/** An effect with what walls do to it, if it flies. */
type StoppedEffect = NewEffect & {
    /** See `EffectView.stops`. */
    stops?: readonly number[];
    /** When it flies into walls, as a part of its time, and what that looks like. The first comes first. */
    crashes?: readonly { progress: number; effect: NewEffect }[];
};
type Playing = StoppedEffect & { id: number; startedAt: number; ticks: number };

/** Effects that an event sets off, and that then play out by themselves. */
export function createOneOffEffects(
    content: Content,
    hits: RecentHits,
    createEffectId: () => number,
    findStop: Ground['findStop'],
) {
    let playing: Playing[] = [];

    const play = (effect: StoppedEffect, time: number) => {
        const ticks = toTicks(EFFECT_SECONDS[effect.style]);
        playing.push({ ...effect, id: createEffectId(), startedAt: time, ticks });
    };

    /** The same effect, but what flies in it ends at walls. */
    const stopAtWalls = (effect: NewEffect): StoppedEffect => {
        const flight = EFFECT_FLIGHTS[effect.style];
        if (!flight) return effect;
        const { position, facing = 0, arc = 0, radius, theme, look } = effect;
        const { takes, abreast = 1, starts = [0] } = flight === 'atOnce' ? { takes: 0 } : flight;
        const ways = spreadFan(facing, { shots: abreast, arc }).map((heading) => {
            const end = {
                x: position.x + Math.cos(heading) * radius,
                y: position.y + Math.sin(heading) * radius,
            };
            const at = findStop(position, end);
            const isStopped = at !== end;
            const stop = isStopped ? Math.hypot(at.x - position.x, at.y - position.y) : radius;
            return { heading, at, isStopped, stop };
        });
        if (!ways.some(({ isStopped }) => isStopped)) return effect;
        const crashes = ways
            .filter(({ isStopped }) => isStopped)
            .flatMap(({ heading, at, stop }) =>
                starts.map((start) => ({
                    progress: start + (stop / radius) * takes,
                    effect: {
                        ...{ style: 'impact' as const, theme, position: at, radius: WALL_IMPACT },
                        // Sparks come back from the wall.
                        facing: heading + Math.PI,
                        ...(look && { look }),
                    },
                })),
            )
            .sort((a, b) => a.progress - b.progress);
        if (flight === 'atOnce') return { ...effect, radius: ways[0]?.stop ?? radius, crashes };
        return { ...effect, stops: ways.map(({ stop }) => stop), crashes };
    };

    /** Shows what has flown into a wall since the last time. Returns whether any of it still flies. */
    const crash = (effect: Playing, time: number): boolean => {
        const { crashes = [], stops = [], startedAt, ticks, style } = effect;
        const progress = getProgress(startedAt, ticks, time);
        const due = crashes.filter((one) => one.progress <= progress);
        if (due.length === 0) return true;
        for (const one of due) play(one.effect, startedAt + one.progress * ticks);
        effect.crashes = crashes.slice(due.length);
        return EFFECT_FLIGHTS[style] === 'atOnce' || stops.length > 1 || effect.crashes.length > 0;
    };

    /** If whoever it follows is gone, it stays where they were last seen. */
    const follow = (effect: Playing, actors: ActorsById, time: number) => {
        if (!effect.follow || time - effect.startedAt > effect.follow.ticks) return;
        effect.position = actors.get(effect.follow.actor)?.position ?? effect.position;
    };

    /** Ends what flew into someone, and returns it. Their attacker may have hit them with something else, elsewhere. */
    const land = (
        { source, target }: EventOf<'hit'> | EventOf<'heal'>,
        actors: ActorsById,
        time: number,
    ): Playing | undefined => {
        const at = actors.get(target)?.position;
        if (!at) return undefined;
        /**
         * How far they are from the way it flew. It may be past them by now: our own flies ahead of the server, and
         * news of what it hit takes a while. Undefined if it hasn't come to them yet.
         */
        const getMiss = ({ position, facing = 0, radius, startedAt, ticks }: Playing) => {
            const [x, y] = [at.x - position.x, at.y - position.y];
            const along = x * Math.cos(facing) + y * Math.sin(facing);
            const flown = radius * getProgress(startedAt, ticks, time);
            if (along < -LANDING_REACH || along > flown + LANDING_REACH) return undefined;
            return Math.abs(x * Math.sin(facing) - y * Math.cos(facing));
        };
        // The one that went straightest at them, as others of a fan fly on beside it, and of those the first.
        const [landed] = playing
            .flatMap((effect) => {
                const miss = effect.landsFor === source ? getMiss(effect) : undefined;
                return miss !== undefined && miss < LANDING_REACH ? [{ effect, miss }] : [];
            })
            .sort((a, b) => a.miss - b.miss);
        playing = playing.filter((effect) => effect !== landed?.effect);
        return landed?.effect;
    };

    return {
        record(event: SimEvent, actors: ActorsById, time: number): void {
            // Lightning and the like come from nothing that flew.
            const landed =
                (event.type === 'hit' && !event.cause) || event.type === 'heal'
                    ? land(event, actors, time)
                    : undefined;
            for (const effect of describeEventEffects(content, event, actors, hits, landed))
                play(stopAtWalls(effect), time);
        },

        view(actors: ActorsById, time: number): EffectView[] {
            const flown = playing;
            playing = [];
            const flying = flown.filter((effect) => crash(effect, time));
            playing = [...flying, ...playing].filter(
                ({ startedAt, ticks }) => getProgress(startedAt, ticks, time) < 1,
            );
            return playing.map((effect) => {
                follow(effect, actors, time);
                const { id, style, theme, position, radius, startedAt, ticks } = effect;
                const { facing = 0, arc = FULL_CIRCLE, origin, height, user } = effect;
                const { edge, stops, look } = effect;
                const from = {
                    ...(look && { look }),
                    ...(origin && { origin }),
                    ...(height && { height }),
                    ...(stops && { stops }),
                    ...(edge !== undefined && { edge }),
                    ...(user !== undefined && { user }),
                    ...(effect.follow && { follows: effect.follow.actor }),
                };
                const progress = getProgress(startedAt, ticks, time);
                return { id, style, theme, position, facing, radius, arc, progress, ...from };
            });
        },
    };
}
