/** How many times as fast aside as whoever fired it something sets off, as the real speed can hardly be seen. */
const EXAGGERATED = 4;
/** In metres per second, so that nobody who is very fast shoots around corners. */
const FASTEST = 18;

/**
 * Where something is beside its way that was fired while moving sideways at `speed`, in metres per second and to the
 * right. It sets off aside, so that it seems to be thrown along, and is back on its way after `home` metres, where it hits
 * someone. `flown` is how far it is by now, in metres, and `pace` how fast it flies. Only for the eye.
 */
export function getDrift(
    speed: number,
    { flown, home, pace }: { flown: number; home: number; pace: number },
): { aside: number; turn: number } {
    const part = Math.min(1, Math.max(0, flown / home));
    const left = 1 - part;
    const slope = Math.max(-FASTEST, Math.min(FASTEST, speed * EXAGGERATED)) / pace;
    return {
        aside: slope * home * part * left ** 2,
        turn: Math.atan(slope * left * (3 * left - 2)),
    };
}

/** How much of a velocity goes to the right of a heading. */
export const getSideways = ({ x, y }: { x: number; y: number }, heading: number): number =>
    y * Math.cos(heading) - x * Math.sin(heading);
