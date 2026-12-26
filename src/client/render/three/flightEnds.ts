import type { FlightView } from '../renderer.ts';

/** Seconds until the body of something that flew is gone. */
const BODY_SECONDS = 0.08;
/** The same for the light around it. */
const LIGHT_SECONDS = 0.3;

const getLeft = (ended: FlightView['ended'], seconds: number) =>
    ended ? Math.max(0, 1 - ended.seconds / seconds) : 1;

/** How much is still there of a body that flies or has ended, from 1 to 0. */
export const getBodyLeft = (ended: FlightView['ended']): number => getLeft(ended, BODY_SECONDS);

/** How much is still there of its light. */
export const getLightLeft = (ended: FlightView['ended']): number =>
    getLeft(ended, LIGHT_SECONDS) ** 2;
