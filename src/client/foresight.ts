import type { SimEvent } from '../sim/events.ts';

/**
 * How far apart in ticks the server may do something from when we foresaw it, counted in our inputs. More than
 * it lets us wait for when the connection stutters. What we foresaw wrongly hides nothing that comes later.
 */
const TOLERANCE = 45;

/** What an event has to have in common with the one that we foresaw. Undefined for what we never foresee. */
function getKey(event: SimEvent): string | undefined {
    if ('unforeseen' in event) return undefined;
    if (event.type === 'skill') return `skill ${event.skill}`;
    if (event.type === 'heal') return `heal ${event.target}`;
    // What a damage type or an item sets off is up to the server, even when it counts as ours.
    if (event.type === 'hit') return event.cause ? undefined : `hit ${event.target}`;
    if (event.type === 'explosion')
        return event.damageType
            ? undefined
            : `explosion ${event.skill ?? ''} ${event.variant ?? ''}`;
    return undefined;
}

/**
 * Remembers what we have shown of our own skills before the server told us, so that each is shown once: what it
 * confirms isn't shown again, and what we missed is shown late rather than never.
 */
export function createForesight() {
    let shown: { key: string; seq: number }[] = [];
    return {
        /** We show this now, at this input of ours. */
        note(event: SimEvent, seq: number): void {
            const key = getKey(event);
            if (key !== undefined) shown.push({ key, seq });
        },
        /** Whether we have shown this, which the server did after this input of ours. Counts once. */
        confirm(event: SimEvent, seq: number): boolean {
            const key = getKey(event);
            const index = shown.findIndex(
                (one) => one.key === key && Math.abs(one.seq - seq) <= TOLERANCE,
            );
            if (index < 0) return false;
            shown.splice(index, 1);
            return true;
        },
        /** Forgets what the server would have confirmed by now, as it has done this input. */
        forget(seq: number): void {
            // What it has just told us of may still be asked about for as long as it takes to be shown.
            shown = shown.filter((one) => one.seq >= seq - 2 * TOLERANCE);
        },
    };
}
