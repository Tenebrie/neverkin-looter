import { toTicks } from '../../sim/config.ts';
import type { AttackKind, Content } from '../../sim/content.ts';
import { getSkillDef } from '../../sim/content.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import { hitFeel } from '../hitFeel.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';

const FLASH_TICKS = toTicks(0.12);

/** Remembers for a moment who was hit, and from where. */
export function createRecentHits(content: Content) {
    /** What strikes by itself is light, whatever they are doing meanwhile. */
    const findKind = ({ source, cause }: EventOf<'hit'>, actors: ActorsById): AttackKind => {
        const skill = cause === undefined ? actors.get(source)?.action?.skill : undefined;
        return (skill !== undefined && getSkillDef(content, skill).attack) || 'light';
    };

    const hits = new Map<
        number,
        { startedAt: number; direction: number | undefined; kind: AttackKind }
    >();
    return {
        record(event: SimEvent, actors: ActorsById, time: number): void {
            if (event.type !== 'hit') return;
            const target = actors.get(event.target)?.position;
            const source = actors.get(event.source)?.position;
            const direction =
                target && source && target !== source
                    ? Math.atan2(target.y - source.y, target.x - source.x)
                    : undefined;
            hits.set(event.target, { startedAt: time, direction, kind: findKind(event, actors) });
        },

        /** Call once per frame. */
        forgetOld(time: number): void {
            for (const [id, { startedAt }] of hits)
                if (getProgress(startedAt, FLASH_TICKS, time) >= 1) hits.delete(id);
        },

        /** Away from the attacker, in radians. Undefined for someone who wasn't hit recently, or by nobody we know of. */
        directionOf: (id: number): number | undefined => hits.get(id)?.direction,

        /** Which attack it was. Light for someone who wasn't hit recently. */
        kindOf: (id: number): AttackKind => hits.get(id)?.kind ?? 'light',

        /** How strongly someone still lights up, from 0 to 1, or more if hits are tuned to be bright. */
        flashOf(id: number, time: number): number {
            const hit = hits.get(id);
            if (!hit) return 0;
            const bright = hitFeel[hit.kind].flash.value;
            return bright * (1 - getProgress(hit.startedAt, FLASH_TICKS, time));
        },
    };
}

export type RecentHits = ReturnType<typeof createRecentHits>;
