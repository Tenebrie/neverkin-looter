import { toTicks } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import type { EffectView } from '../render/renderer.ts';
import { EFFECT_SECONDS } from '../render/renderer.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';
import type { NewEffect } from './eventEffects.ts';
import { describeEventEffects } from './eventEffects.ts';
import type { RecentHits } from './recentHits.ts';
import { FULL_CIRCLE } from './skillVfx.ts';

/** How close to someone something has to be to have hit them. Large bodies and late news count. */
const LANDING_REACH = 1.8;

type Playing = NewEffect & { id: number; startedAt: number; ticks: number };

/** Effects that an event sets off, and that then play out by themselves. */
export function createOneOffEffects(
    content: Content,
    hits: RecentHits,
    createEffectId: () => number,
) {
    let playing: Playing[] = [];

    /** If whoever it follows is gone, it stays where they were last seen. */
    const follow = (effect: Playing, actors: ActorsById, time: number) => {
        if (!effect.follow || time - effect.startedAt > effect.follow.ticks) return;
        effect.position = actors.get(effect.follow.actor)?.position ?? effect.position;
    };

    /** Ends what flew into someone. Their attacker may have hit them with something else, elsewhere. */
    const land = (
        { source, target }: EventOf<'hit'> | EventOf<'heal'>,
        actors: ActorsById,
        time: number,
    ) => {
        const at = actors.get(target)?.position;
        if (!at) return;
        const getDistance = ({ position, facing = 0, radius, startedAt, ticks }: Playing) => {
            const flown = radius * getProgress(startedAt, ticks, time);
            const x = position.x + Math.cos(facing) * flown - at.x;
            const y = position.y + Math.sin(facing) * flown - at.y;
            return Math.hypot(x, y);
        };
        // The closest, as others of a fan fly on beside it.
        const [landed] = playing
            .filter((effect) => effect.landsFor === source && getDistance(effect) < LANDING_REACH)
            .sort((a, b) => getDistance(a) - getDistance(b));
        playing = playing.filter((effect) => effect !== landed);
    };

    return {
        record(event: SimEvent, actors: ActorsById, time: number): void {
            if (event.type === 'hit' || event.type === 'heal') land(event, actors, time);
            for (const effect of describeEventEffects(content, event, actors, hits)) {
                const ticks = toTicks(EFFECT_SECONDS[effect.style]);
                playing.push({ ...effect, id: createEffectId(), startedAt: time, ticks });
            }
        },

        view(actors: ActorsById, time: number): EffectView[] {
            playing = playing.filter(
                ({ startedAt, ticks }) => getProgress(startedAt, ticks, time) < 1,
            );
            return playing.map((effect) => {
                follow(effect, actors, time);
                const { id, style, theme, position, radius, startedAt, ticks } = effect;
                const { facing = 0, arc = FULL_CIRCLE, origin, height, user, edge } = effect;
                const from = {
                    ...(origin && { origin }),
                    ...(height && { height }),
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
