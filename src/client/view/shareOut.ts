import type { DamageMix, DamageType } from '../../sim/stats.ts';
import { DAMAGE_TYPES } from '../../sim/stats.ts';

/** Shares that differ by less than this are the same, as sums of parts are never quite exact. */
const SAME = 1e-9;

/**
 * Which type each shot of a fan is, from left to right, by the shares of a mix. The same mix always gives the
 * same, so that everyone sees the same and one fan looks like the next. Each type gets the whole shots that it
 * has, and the largest rests get what is left. The first in `DAMAGE_TYPES` wins a tie.
 */
export function shareOut(mix: DamageMix, shots: number): DamageType[] {
    const parts = DAMAGE_TYPES.flatMap((type) => {
        const due = (mix[type] ?? 0) * shots;
        const whole = Math.floor(due + SAME);
        return due > 0 ? [{ type, count: whole, rest: due - whole, given: 0 }] : [];
    });
    const left = shots - parts.reduce((sum, { count }) => sum + count, 0);
    const byRest = parts.toSorted((a, b) =>
        Math.abs(a.rest - b.rest) < SAME ? 0 : b.rest - a.rest,
    );
    for (const part of byRest.slice(0, left)) part.count++;

    // Mixed evenly: next is always the one that is furthest behind where it should be by now.
    return Array.from({ length: parts.length > 0 ? shots : 0 }, (_, index) => {
        const behind = ({ count, given }: (typeof parts)[number]) =>
            given < count ? (count * (index + 1)) / shots - given : -Infinity;
        const next = parts.reduce((one, other) =>
            behind(other) > behind(one) + SAME ? other : one,
        );
        next.given++;
        return next.type;
    });
}
