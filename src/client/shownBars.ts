import type { ActorView } from './render/renderer.ts';

/** What the bars above someone show. */
export type Bars = Pick<
    ActorView,
    'health' | 'healthGhost' | 'barrier' | 'meter' | 'resource' | 'claimed' | 'barsShown'
>;

/** How long our own bars take to appear and to go, in seconds. */
const FADE_SECONDS = 0.25;

/** A barrier takes long for the very last bit, which is no news. */
const NEARLY_ALL = 0.95;

/** Whether there is anything to show: nobody wants to see a full bar over everyone. */
export const hasNews = ({
    health = 1,
    healthGhost = health,
    barrier = 1,
    meter,
    claimed = 0,
}: Bars): boolean =>
    health > 0 &&
    (Math.min(health, healthGhost) < 1 ||
        barrier < NEARLY_ALL ||
        meter !== undefined ||
        claimed > 0);

/** How visible someone's bars are, from 0 to 1. They go with the dead. */
export function getBarOpacity(bars: Bars): number {
    if ((bars.health ?? 1) <= 0) return 0;
    return bars.barsShown ?? (hasNews(bars) ? 1 : 0);
}

/**
 * Our own bars, which also show while there is nothing to tell, if they are `needed`: in a rift, and in any
 * fight. They fade, as they come and go right where one looks.
 */
export function createOwnBars() {
    let shown = 0;
    return {
        /** Call once per frame. Returns `ActorView.barsShown`. */
        update(bars: Bars, needed: boolean, seconds: number): number {
            const step = seconds / FADE_SECONDS;
            shown = needed || hasNews(bars) ? Math.min(1, shown + step) : Math.max(0, shown - step);
            return shown;
        },
    };
}
