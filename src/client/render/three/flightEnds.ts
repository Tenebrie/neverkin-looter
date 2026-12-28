import type { FlightEnd } from '../renderer.ts';
import { SPENT_SECONDS } from '../renderer.ts';

/** Seconds until the body of something that flew is gone: it dies on its way, or bursts into whoever it hit. */
const BODY_SECONDS = { spent: SPENT_SECONDS, landed: 0.07 } satisfies Record<
    FlightEnd['how'],
    number
>;
/** The same for the light around it. */
const LIGHT_SECONDS = 0.3;
/** Seconds that the flash takes in which a body bursts. */
const BURST_SECONDS = 0.16;

const getLeft = (ended: FlightEnd | undefined, seconds: number) =>
    ended ? Math.max(0, 1 - ended.seconds / seconds) : 1;

/** How much is still there of a body that flies or has ended, from 1 to 0. */
export const getBodyLeft = (ended?: FlightEnd): number =>
    ended ? getLeft(ended, BODY_SECONDS[ended.how]) ** 1.4 : 1;

/** How much is still there of its light. */
export const getLightLeft = (ended?: FlightEnd): number => getLeft(ended, LIGHT_SECONDS) ** 2;

/**
 * The flash of light in which a body bursts where it hits, from 1 to 0. It is brightest at once, so that it takes over
 * from the body. 0 for what flies on, or was spent.
 */
export const getBurst = (ended?: FlightEnd): number =>
    ended?.how === 'landed' ? getLeft(ended, BURST_SECONDS) ** 2 : 0;

/** How much still comes off it, such as sparks. */
export const getEmission = (ended?: FlightEnd): number =>
    ended?.how === 'landed' ? 0 : getBodyLeft(ended);
