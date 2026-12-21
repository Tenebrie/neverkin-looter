import { toTicks } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { DamageNumber } from '../damageNumbers.ts';
import { getProgress } from '../timing.ts';
import type { ActorsById } from './actorsById.ts';

const SHOWN_TICKS = toTicks(0.8);
/** How long a number keeps others out of its lane. */
const LANE_TICKS = toTicks(0.4);
/** More at once couldn't be read anyway. */
const MAX_NUMBERS = 150;

type Entry = Omit<DamageNumber, 'progress'> & { startedAt: number; target: number };

/** Remembers the damage that floats up as a number: critical hits, and what we take ourselves. */
export function createRecentDamage(content: Content) {
    let entries: Entry[] = [];

    /** The first lane without a recent number on the same target. */
    const findFreeLane = (target: number, time: number): number => {
        const taken = new Set(
            entries
                .filter((entry) => entry.target === target && time - entry.startedAt < LANE_TICKS)
                .map(({ lane }) => lane),
        );
        let lane = 0;
        while (taken.has(lane)) lane++;
        return lane;
    };

    return {
        record(event: SimEvent, actors: ActorsById, time: number, self?: number): void {
            if (event.type !== 'hit') return;
            const target = actors.get(event.target);
            const isOurs = event.target === self;
            // Every hit would be too much to look at.
            if (!target || !(event.critical || isOurs)) return;
            const { damageType, amount, resisted = 0 } = event;
            const color =
                damageType === 'physical'
                    ? undefined
                    : content.damageTypes?.[damageType].theme.main;
            entries.push({
                target: target.id,
                lane: findFreeLane(target.id, time),
                amount,
                ...(amount <= 0 && resisted > 0 && { text: 'Immune' }),
                ...(color !== undefined && { color }),
                kind: isOurs ? 'taken' : event.source === self ? 'own' : 'friend',
                position: { ...target.position },
                height: getActorDef(content, target.kind).model?.height ?? 1,
                startedAt: time,
            });
        },

        view(time: number): DamageNumber[] {
            entries = entries
                .filter(({ startedAt }) => time - startedAt < SHOWN_TICKS)
                .slice(-MAX_NUMBERS);
            return entries.map((entry) => ({
                ...entry,
                progress: getProgress(entry.startedAt, SHOWN_TICKS, time),
            }));
        },
    };
}
