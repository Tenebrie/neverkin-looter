import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef, getSkillDef } from '../../sim/content.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import { getWindupProgress } from '../../sim/skills.ts';
import type { Vec2 } from '../../sim/world.ts';
import type { AreaView, EffectView } from '../render/renderer.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';
import { FULL_CIRCLE, getSkillLook } from './skillLooks.ts';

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

    /** The whole area, and on top of it a part that grows until it happens. */
    const describeArea = (
        { kind, skill, variant }: { kind: string; skill?: string; variant?: string },
        area: Pick<AreaView, 'position' | 'facing' | 'radius' | 'arc'>,
        progress: number,
    ): AreaView[] => {
        const isDanger = getActorDef(content, kind).team === 'monsters';
        const look = getSkillLook(content, skill, kind, variant);
        const color = isDanger ? DANGER_COLOR : (look.warning ?? look.palette.main);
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

    const describeFlight = (telegraph: Telegraph, progress: number): EffectView[] => {
        const { id, kind, skill, variant, position, radius } = telegraph;
        const { palette, flight, link } = getSkillLook(content, skill, kind, variant);
        // A flight keeps its start, but life flows to wherever its new owner is now.
        const isLink = telegraph.follow !== undefined;
        const style = isLink ? link : flight;
        const origin = isLink ? telegraph.sourcePosition : telegraph.from;
        if (!style || !origin) return [];
        const shape = { position, origin, facing: 0, radius, arc: FULL_CIRCLE };
        return [{ id, style, palette, ...shape, progress }];
    };

    const progressOf = ({ startedAt, seconds }: Telegraph, time: number) =>
        getProgress(startedAt, seconds * TICK_RATE, time);

    const describeWindups = (actors: ActorsById): AreaView[] =>
        [...actors.values()].flatMap((actor) => {
            const { action, kind, position, facing } = actor;
            const progress = getWindupProgress(actor, content);
            if (!action || progress === undefined) return [];
            const { skill } = action;
            if (!getSkillLook(content, skill, kind).windup) return [];
            const { range: radius, arc } = getSkillDef(content, skill).area;
            return describeArea({ kind, skill }, { position, facing, radius, arc }, progress);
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
            telegraphs = telegraphs.filter((telegraph) => progressOf(telegraph, time) < 1);
            for (const telegraph of telegraphs) follow(telegraph, actors);
            const areas = telegraphs.flatMap((telegraph) => {
                const { position, radius } = telegraph;
                const area = { position, facing: 0, radius, arc: FULL_CIRCLE };
                return describeArea(telegraph, area, progressOf(telegraph, time));
            });
            return {
                areas: [...areas, ...describeWindups(actors)],
                flights: telegraphs.flatMap((telegraph) =>
                    describeFlight(telegraph, progressOf(telegraph, time)),
                ),
            };
        },
    };
}
