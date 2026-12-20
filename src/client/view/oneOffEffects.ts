import { toTicks } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { EffectView, ObjectLook } from '../render/renderer.ts';
import { EFFECT_SECONDS } from '../render/renderer.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';
import type { NewEffect } from './eventEffects.ts';
import { describeEventEffects } from './eventEffects.ts';
import type { RecentHits } from './recentHits.ts';
import { FULL_CIRCLE } from './skillLooks.ts';

type Playing = NewEffect & { id: number; startedAt: number; ticks: number };

/** Effects that an event sets off, and that then play out by themselves. */
export function createOneOffEffects(
    content: Content,
    objectLooks: Readonly<Record<string, ObjectLook>>,
    hits: RecentHits,
    createEffectId: () => number,
) {
    let playing: Playing[] = [];

    /** If whoever it follows is gone, it stays where they were last seen. */
    const follow = (effect: Playing, actors: ActorsById, time: number) => {
        if (!effect.follow || time - effect.startedAt > effect.follow.ticks) return;
        effect.position = actors.get(effect.follow.actor)?.position ?? effect.position;
    };

    return {
        record(event: SimEvent, actors: ActorsById, time: number): void {
            for (const effect of describeEventEffects(content, objectLooks, event, actors, hits)) {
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
                const { id, style, palette, position, radius, startedAt, ticks } = effect;
                const { facing = 0, arc = FULL_CIRCLE } = effect;
                const progress = getProgress(startedAt, ticks, time);
                return { id, style, palette, position, facing, radius, arc, progress };
            });
        },
    };
}
