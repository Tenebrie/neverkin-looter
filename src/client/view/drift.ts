/**
 * Where something is beside its way that was fired while moving sideways at `speed`, in metres per second and to the
 * right. It sets off as fast as whoever fired it, so that it seems to come from them, and is back on its way at the end.
 * What it hits doesn't go by this, and it is never further off than about a third of a metre at a run. `part` is how much of
 * its way is behind it, which takes it this many `seconds` and is `reach` long.
 */
export function getDrift(
    speed: number,
    { part, seconds, reach }: { part: number; seconds: number; reach: number },
): { aside: number; turn: number } {
    const left = 1 - Math.min(1, Math.max(0, part));
    const far = speed * seconds;
    return {
        aside: far * (1 - left) * left ** 2,
        turn: Math.atan((far * left * (3 * left - 2)) / reach),
    };
}

/** How much of a velocity goes to the right of a heading. */
export const getSideways = ({ x, y }: { x: number; y: number }, heading: number): number =>
    y * Math.cos(heading) - x * Math.sin(heading);
