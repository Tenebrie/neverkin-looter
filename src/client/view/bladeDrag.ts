/** How much slower a blade goes while it drags. */
const SLOWED = 0.85;
/** How long it takes to catch up, compared with how long it dragged. */
const CATCHES_UP = 2.5;
/** The most of a recovery that dragging and catching up may take. */
const MOST = 0.9;

/**
 * How far through its recovery a move looks, from 0 to 1, if its blade met a body and drags for a moment, in seconds:
 * nearly still at first, and then faster until it is where it would be. Only the pose of whoever strikes waits. What they
 * do, and everyone else, goes on.
 */
export function dragBlade(progress: number, seconds: number, recovery: number): number {
    if (progress <= 0 || seconds <= 0) return progress;
    const drags = Math.min(seconds / recovery, MOST / (1 + CATCHES_UP));
    if (progress < drags) return progress * (1 - SLOWED);
    const part = Math.min(1, (progress - drags) / (drags * CATCHES_UP));
    return progress - SLOWED * drags * (1 - part * part * (3 - 2 * part));
}
