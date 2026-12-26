import type { Activity, Attention } from '../net/attention.ts';

/** What the player's attention is on in one frame. */
export interface Glance {
    activity: Activity;
    /** The item whose tooltip is open, by id. */
    read: number | undefined;
    /** The items on the ground whose names are in sight, by id. */
    seen: Iterable<number>;
}

const SEND_SECONDS = 1;
/** Frames further apart than this were in a hidden tab, or a stall. */
const LONGEST_FRAME = 0.5;

/** Adds up where the attention goes, and hands it over about once a second. */
export function createAttentionMeter(
    send: (attention: Attention) => void,
): (seconds: number, glance: Glance) => void {
    let total = 0;
    let activities: Partial<Record<Activity, number>> = {};
    let read: Record<number, number> = {};
    let seen: Record<number, number> = {};
    return (seconds, glance) => {
        if (seconds > LONGEST_FRAME) return;
        total += seconds;
        activities[glance.activity] = (activities[glance.activity] ?? 0) + seconds;
        if (glance.read !== undefined) read[glance.read] = (read[glance.read] ?? 0) + seconds;
        for (const id of glance.seen) seen[id] = (seen[id] ?? 0) + seconds;
        if (total < SEND_SECONDS) return;
        send({ activities, read, seen });
        total = 0;
        [activities, read, seen] = [{}, {}, {}];
    };
}
