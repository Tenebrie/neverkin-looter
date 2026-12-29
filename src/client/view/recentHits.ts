import { toTicks } from '../../sim/config.ts';
import { getMaxHealth } from '../../sim/actorStats.ts';
import type { AttackKind, Content } from '../../sim/content.ts';
import { isPlayer } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { Actor } from '../../sim/world.ts';
import { hitFeel } from '../hitFeel.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';

const FLASH_TICKS = toTicks(0.12);

/** The part of a player's health that a hit takes to show in full, and how much is left of the smallest. */
const FELT = { full: 0.1, least: 0.12 };
/** How much shows of a hit that was on someone else, as a whole crowd takes those at once. */
const SHARED = 0.2;

/**
 * How much of a hit shows on whoever took it, up to 1. On players it goes by how much of their health it took, as many
 * small ones would hide them, and look no different from one that they should worry about.
 */
export function weighHit(content: Content, target: Actor, amount: number): number {
    if (!isPlayer(content, target)) return 1;
    const part = amount / getMaxHealth(content, target) / FELT.full;
    return Math.min(1, Math.max(FELT.least, part));
}

/** Remembers for a moment who was hit, and from where. */
export function createRecentHits(content: Content) {
    const hits = new Map<
        number,
        { startedAt: number; direction: number | undefined; kind: AttackKind; weight: number }
    >();
    return {
        record(event: SimEvent, actors: ActorsById, time: number): void {
            if (event.type !== 'hit') return;
            const struck = actors.get(event.target);
            const target = struck?.position;
            const source = actors.get(event.source)?.position;
            const direction =
                target && source && target !== source
                    ? Math.atan2(target.y - source.y, target.x - source.x)
                    : undefined;
            hits.set(event.target, {
                ...{ startedAt: time, direction, kind: event.attack ?? 'light' },
                weight:
                    (struck ? weighHit(content, struck, event.amount) : 1) *
                    (event.from === undefined ? 1 : SHARED),
            });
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

        /** How much of it shows, see `weighHit`. All of it for someone who wasn't hit recently. */
        weightOf: (id: number): number => hits.get(id)?.weight ?? 1,

        /** How strongly someone still lights up, from 0 to 1, or more if hits are tuned to be bright. */
        flashOf(id: number, time: number): number {
            const hit = hits.get(id);
            if (!hit) return 0;
            const bright = hitFeel[hit.kind].flash.value * hit.weight;
            return bright * (1 - getProgress(hit.startedAt, FLASH_TICKS, time));
        },
    };
}

export type RecentHits = ReturnType<typeof createRecentHits>;
