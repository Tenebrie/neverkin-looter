import { toTicks } from '../../sim/config.ts';
import type { SimEvent } from '../../sim/events.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';

const FLASH_TICKS = toTicks(0.12);

/** Remembers for a moment who was hit, and from where. */
export function createRecentHits() {
    const hits = new Map<number, { startedAt: number; direction: number }>();
    return {
        record(event: SimEvent, actors: ActorsById, time: number): void {
            if (event.type !== 'hit') return;
            const target = actors.get(event.target)?.position;
            const source = actors.get(event.source)?.position;
            const direction =
                target && source ? Math.atan2(target.y - source.y, target.x - source.x) : 0;
            hits.set(event.target, { startedAt: time, direction });
        },

        /** Call once per frame. */
        forgetOld(time: number): void {
            for (const [id, { startedAt }] of hits)
                if (getProgress(startedAt, FLASH_TICKS, time) >= 1) hits.delete(id);
        },

        /** Away from the attacker, in radians. 0 for someone who wasn't hit recently. */
        directionOf: (id: number): number => hits.get(id)?.direction ?? 0,

        /** How strongly someone still lights up, from 0 to 1. */
        flashOf(id: number, time: number): number {
            const hit = hits.get(id);
            return hit ? 1 - getProgress(hit.startedAt, FLASH_TICKS, time) : 0;
        },
    };
}

export type RecentHits = ReturnType<typeof createRecentHits>;
