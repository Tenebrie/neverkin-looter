import type { Actor } from '../../sim/world.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDefOfKind, getSkillDef } from '../../sim/content.ts';
import { getRadius } from '../../sim/actorStats.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import { getArea, getWindupProgress } from '../../sim/skills.ts';
import type { Ground } from '../../sim/ground.ts';
import type { Vec2 } from '../../sim/world.ts';
import type { AreaOutline, AreaView, EffectView } from '../render/renderer.ts';
import { END_SECONDS, isFlyingStyle } from '../render/renderer.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';
import { FULL_CIRCLE, getSkillVfx } from './skillVfx.ts';

/** Nothing of ours has this colour. */
const DANGER_COLOR = 0xff3020;
/** Seconds in which an area of ours fades once it is over. One that warns of enemies is gone at once, as is the danger. */
const FADE_SECONDS = 0.4;

type Telegraph = EventOf<'telegraph'> & {
    id: number;
    startedAt: number;
    /** Where its source was last seen, if it follows someone. */
    sourcePosition?: Vec2;
};

/** Where something of this radius ends that rolls from one place to another. */
export type FindRollEnd = (from: Vec2, to: Vec2, radius: number) => Vec2;

/**
 * Areas on the ground where something is about to happen, and whatever is on its way there. They come
 * from skills that wind up, and from telegraphs, which a skill places anywhere it likes.
 */
export function createWarnings(
    content: Content,
    createEffectId: () => number,
    { findStop, findRollEnd }: { findStop: Ground['findStop']; findRollEnd: FindRollEnd },
) {
    let telegraphs: Telegraph[] = [];
    let fading: { areas: readonly AreaView[]; endedAt: number }[] = [];
    /** What flew in the last frame, and since when it no longer does. */
    let flown: { view: EffectView; endedAt?: number }[] = [];

    const isDangerous = (kind: string) => getActorDefOfKind(content, kind).team === 'monsters';

    /** The whole area, and on top of it a part that grows until it happens. */
    const describeArea = (
        {
            kind,
            skill,
            variant,
            hand,
        }: Pick<EventOf<'telegraph'>, 'kind' | 'skill' | 'variant' | 'hand'>,
        area: Pick<AreaView, 'position' | 'facing' | 'radius'> & AreaOutline,
        progress: number,
        user: Actor | undefined,
    ): AreaView[] => {
        const isDanger = isDangerous(kind);
        const { theme } = getSkillVfx(content, skill, kind, variant, user, hand);
        const color = isDanger ? DANGER_COLOR : (theme.warning ?? theme.main);
        // Our own may overlap a lot, and matter less than what can hurt us.
        const strength = isDanger ? 1 : 1 / Math.sqrt(Math.max(1, telegraphs.length));
        return [
            { ...area, color, opacity: 0.2 * strength },
            { ...area, color, opacity: 0.35 * strength, radius: area.radius * progress },
        ];
    };

    /** If someone is gone, what has to do with them stays where they were last seen. */
    const follow = (telegraph: Telegraph, actors: ActorsById) => {
        if (telegraph.follow === undefined) return;
        telegraph.position = actors.get(telegraph.follow)?.position ?? telegraph.position;
        const source = actors.get(telegraph.source);
        if (source) telegraph.sourcePosition = source.position;
    };

    const describeFlight = (
        telegraph: Telegraph,
        progress: number,
        user: Actor | undefined,
    ): EffectView[] => {
        const { id, kind, skill, variant, position, radius, hand } = telegraph;
        const { theme, flight, link } = getSkillVfx(content, skill, kind, variant, user, hand);
        // A flight keeps its start, but life flows to wherever its new owner is now.
        const isLink = telegraph.follow !== undefined;
        const style = isLink ? link : flight;
        const origin = isLink ? telegraph.sourcePosition : telegraph.from;
        if (!style || !origin) return [];
        const shape = { position, origin, facing: 0, radius, arc: FULL_CIRCLE };
        const flights = [{ index: 0, heading: 0, part: progress }];
        return [{ id, style, theme, ...shape, progress, ...(isFlyingStyle(style) && { flights }) }];
    };

    /** What has landed, or was called off on its way, ends where it is. */
    const endFlights = (
        flying: readonly EffectView[],
        landedAt: ReadonlyMap<number, number>,
        time: number,
    ) => {
        const isFlying = new Set(flying.map(({ id }) => id));
        const ended = flown.flatMap(({ view, endedAt }) => {
            if (isFlying.has(view.id)) return [];
            const landed = landedAt.get(view.id);
            const since = endedAt ?? landed ?? time;
            return [
                {
                    view: landed === undefined ? view : { ...view, progress: 1 },
                    endedAt: since,
                    seconds: (time - since) / TICK_RATE,
                },
            ];
        });
        const left = ended.filter(({ seconds }) => seconds < END_SECONDS);
        flown = [
            ...flying.filter(({ style }) => isFlyingStyle(style)).map((view) => ({ view })),
            ...left,
        ];
        return left.map(({ view, seconds }): EffectView => {
            const part = view.progress;
            const how = part >= 1 ? 'landed' : 'spent';
            const ended = { seconds, how, part } as const;
            return { ...view, flights: [{ index: 0, heading: 0, part, ended }] };
        });
    };

    const progressOf = ({ startedAt, seconds }: Telegraph, time: number) =>
        getProgress(startedAt, seconds * TICK_RATE, time);

    const describeTelegraph = (
        telegraph: Telegraph,
        actors: ActorsById,
        time: number,
    ): AreaView[] => {
        const { kind, skill, variant, position, radius, slice } = telegraph;
        if (getSkillVfx(content, skill, kind, variant).isSudden) return [];
        const area = { position, radius, ...(slice ?? { facing: 0, arc: FULL_CIRCLE }) };
        const user = actors.get(telegraph.source);
        return describeArea(telegraph, area, progressOf(telegraph, time), user);
    };

    /** What is over, and less of it every frame. */
    const viewFading = (time: number): AreaView[] => {
        const getLeft = (endedAt: number) => 1 - (time - endedAt) / TICK_RATE / FADE_SECONDS;
        fading = fading.filter(({ endedAt }) => getLeft(endedAt) > 0);
        return fading.flatMap(({ areas, endedAt }) =>
            areas.map((area) => ({ ...area, opacity: area.opacity * getLeft(endedAt) ** 2 })),
        );
    };

    /**
     * Whatever comes down a lane ends at a wall, and so does its warning. Someone who comes themselves also ends at
     * water, and at anything that they can't walk through.
     */
    const getLaneLength = (actor: Actor, skill: string, range: number): number => {
        const { position, facing } = actor;
        const end = {
            x: position.x + Math.cos(facing) * range,
            y: position.y + Math.sin(facing) * range,
        };
        const isDash = getSkillDef(content, skill).carries?.by === 'dash';
        const radius = isDash ? getRadius(content, actor) : 0;
        const stop = isDash ? findRollEnd(position, end, radius) : findStop(position, end);
        // Up to its front.
        return Math.min(range, Math.hypot(stop.x - position.x, stop.y - position.y) + radius);
    };

    const describeWindups = (actors: ActorsById): AreaView[] =>
        [...actors.values()].flatMap((actor) => {
            const { action, kind, position, facing } = actor;
            const progress = getWindupProgress(actor, content);
            if (!action || progress === undefined) return [];
            const { skill } = action;
            const { windup, isSudden } = getSkillVfx(content, skill, kind);
            if (!windup || isSudden) return [];
            const { range, ...shape } = getArea(content, actor, skill);
            const outline: AreaOutline =
                shape.width === undefined ? { arc: shape.arc } : { width: shape.width };
            const radius = shape.width === undefined ? range : getLaneLength(actor, skill, range);
            return describeArea(
                { kind, skill },
                { position, facing, radius, ...outline },
                progress,
                actor,
            );
        });

    return {
        record(event: SimEvent, time: number): void {
            if (event.type === 'telegraph') {
                if (event.replaces) {
                    const isReplaced = ({ source, ability }: Telegraph) =>
                        source === event.source && ability === event.ability;
                    const gone = new Set(telegraphs.filter(isReplaced).map(({ id }) => id));
                    telegraphs = telegraphs.filter(({ id }) => !gone.has(id));
                    // What flew goes on as part of the new one.
                    flown = flown.filter(({ view }) => !gone.has(view.id));
                }
                telegraphs.push({ ...event, id: createEffectId(), startedAt: time });
            } else if (event.type === 'cancel') {
                telegraphs = telegraphs.filter(
                    ({ source, ability }) => source !== event.source || ability !== event.ability,
                );
            }
        },

        view(actors: ActorsById, time: number): { areas: AreaView[]; flights: EffectView[] } {
            const landedAt = new Map(
                telegraphs
                    .filter((telegraph) => progressOf(telegraph, time) >= 1)
                    .map(({ id, startedAt, seconds }) => [id, startedAt + seconds * TICK_RATE]),
            );
            for (const telegraph of telegraphs) {
                const endedAt = landedAt.get(telegraph.id);
                if (endedAt !== undefined && !isDangerous(telegraph.kind))
                    fading.push({ areas: describeTelegraph(telegraph, actors, time), endedAt });
            }
            telegraphs = telegraphs.filter(({ id }) => !landedAt.has(id));
            for (const telegraph of telegraphs) follow(telegraph, actors);
            const areas = telegraphs.flatMap((one) => describeTelegraph(one, actors, time));
            const flying = telegraphs.flatMap((telegraph) =>
                describeFlight(
                    telegraph,
                    progressOf(telegraph, time),
                    actors.get(telegraph.source),
                ),
            );
            return {
                areas: [...areas, ...viewFading(time), ...describeWindups(actors)],
                flights: [...flying, ...endFlights(flying, landedAt, time)],
            };
        },
    };
}
