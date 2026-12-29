import { toTicks } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getSize } from '../../sim/actorStats.ts';
import { getActorDef } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { Actor } from '../../sim/world.ts';
import type { DamageNumber } from '../damageNumbers.ts';
import { getProgress } from '../timing.ts';
import { getEvasionTheme } from './eventEffects.ts';
import type { ActorsById } from './actorsById.ts';

const SHOWN_TICKS = toTicks(0.8);
/** How long a number keeps others out of its lane. */
const LANE_TICKS = toTicks(0.4);
/** More at once couldn't be read anyway. */
const MAX_NUMBERS = 150;

type Entry = Omit<DamageNumber, 'progress'> & { startedAt: number; target: number };

/**
 * Remembers what floats up as a number: critical hits, what we take ourselves, and what our healing
 * gives back or anyone's gives us.
 */
export function createRecentDamage(content: Content, getLift: (id: number) => number = () => 0) {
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

    const add = (
        target: Actor,
        time: number,
        {
            color,
            ...number
        }: Pick<Entry, 'amount' | 'text' | 'kind'> & {
            color: number | undefined;
        },
    ) => {
        entries.push({
            ...number,
            ...(color !== undefined && { color }),
            target: target.id,
            lane: findFreeLane(target.id, time),
            position: { ...target.position },
            height: (getActorDef(content, target).model?.height ?? 1) * getSize(content, target),
            lift: getLift(target.id),
            startedAt: time,
        });
    };

    return {
        record(event: SimEvent, actors: ActorsById, time: number, self?: number): void {
            if (event.type === 'heal') {
                const healed = actors.get(event.target);
                const isOurs = event.target === self;
                // At full health there is nothing to say, though it does leave its status.
                if (!healed || event.amount <= 0 || !(isOurs || event.source === self)) return;
                add(healed, time, {
                    amount: event.amount,
                    text: `+${Math.max(1, Math.round(event.amount))}`,
                    color: content.damageTypes?.[event.damageType].theme.main,
                    kind: 'healed',
                });
                return;
            }
            if (event.type === 'evade') {
                const evader = actors.get(event.target);
                if (!evader || event.target !== self) return;
                const { amount } = event;
                const color = getEvasionTheme(content).main;
                const text = event.missed ? 'Missed' : 'Evaded';
                add(evader, time, { amount, text, color, kind: 'evaded' });
                return;
            }
            if (event.type !== 'hit') return;
            const target = actors.get(event.target);
            const isOurs = event.target === self;
            // Every hit would be too much to look at.
            if (!target || !(event.critical || isOurs)) return;
            const { damageType, amount, resisted = 0 } = event;
            // What only heals allies says nothing over enemies.
            if (amount <= 0 && resisted <= 0 && !event.shielded) return;
            const color =
                damageType === 'physical'
                    ? undefined
                    : content.damageTypes?.[damageType].theme.main;
            add(target, time, {
                amount,
                ...(amount <= 0 && resisted > 0 && { text: 'Immune' }),
                kind: isOurs ? 'taken' : event.source === self ? 'own' : 'friend',
                color,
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
