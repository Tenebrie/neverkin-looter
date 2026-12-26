import type { Actor } from '../../sim/world.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDefOfKind } from '../../sim/content.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import { getArea, getWindupProgress } from '../../sim/skills.ts';
import type { Vec2 } from '../../sim/world.ts';
import type { AreaView, EffectView } from '../render/renderer.ts';
import { END_SECONDS, isFlyingStyle } from '../render/renderer.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';
import { FULL_CIRCLE, getSkillVfx } from './skillVfx.ts';

/** Nothing of ours has this colour. */
const DANGER_COLOR = 0xff3020;

type Telegraph = EventOf<'telegraph'> & {
    id: number;
    startedAt: number;
    /** Where its source was last seen, if it follows someone. */
    sourcePosition?: Vec2;
};

/**
 * Areas on the ground where something is about to happen, and whatever is on its way there. They come
 * from skills that wind up, and from telegraphs, which a skill places anywhere it likes.
 */
export function createWarnings(content: Content, createEffectId: () => number) {
    let telegraphs: Telegraph[] = [];
    /** What flew in the last frame, and since when it no longer does. */
    let flown: { view: EffectView; endedAt?: number }[] = [];

    /** The whole area, and on top of it a part that grows until it happens. */
    const describeArea = (
        { kind, skill, variant }: { kind: string; skill?: string; variant?: string },
        area: Pick<AreaView, 'position' | 'facing' | 'radius' | 'arc'>,
        progress: number,
        user: Actor | undefined,
    ): AreaView[] => {
        const isDanger = getActorDefOfKind(content, kind).team === 'monsters';
        const { theme } = getSkillVfx(content, skill, kind, variant, user);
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
        const { id, kind, skill, variant, position, radius } = telegraph;
        const { theme, flight, link } = getSkillVfx(content, skill, kind, variant, user);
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

    const describeWindups = (actors: ActorsById): AreaView[] =>
        [...actors.values()].flatMap((actor) => {
            const { action, kind, position, facing } = actor;
            const progress = getWindupProgress(actor, content);
            if (!action || progress === undefined) return [];
            const { skill } = action;
            const { windup, isSudden } = getSkillVfx(content, skill, kind);
            if (!windup || isSudden) return [];
            const { range: radius, arc } = getArea(content, actor, skill);
            const area = { position, facing, radius, arc };
            return describeArea({ kind, skill }, area, progress, actor);
        });

    return {
        record(event: SimEvent, time: number): void {
            if (event.type === 'telegraph') {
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
            telegraphs = telegraphs.filter(({ id }) => !landedAt.has(id));
            for (const telegraph of telegraphs) follow(telegraph, actors);
            const areas = telegraphs.flatMap((telegraph) => {
                const { kind, skill } = telegraph;
                if (getSkillVfx(content, skill, kind).isSudden) return [];
                const { position, radius } = telegraph;
                const area = { position, facing: 0, radius, arc: FULL_CIRCLE };
                const user = actors.get(telegraph.source);
                return describeArea(telegraph, area, progressOf(telegraph, time), user);
            });
            const flying = telegraphs.flatMap((telegraph) =>
                describeFlight(
                    telegraph,
                    progressOf(telegraph, time),
                    actors.get(telegraph.source),
                ),
            );
            return {
                areas: [...areas, ...describeWindups(actors)],
                flights: [...flying, ...endFlights(flying, landedAt, time)],
            };
        },
    };
}
