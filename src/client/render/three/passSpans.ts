/** When something on the graphics card began and ended, in milliseconds. */
export interface Span {
    begin: number;
    end: number;
}

/**
 * What each of some passes takes, in whichever order they are given. Graphics cards begin a pass while they still work on the one
 * before, and it then waits, so its whole span says too much. Only what comes after everything before it counts,
 * and all of them together never take longer than there was time.
 */
export function createSpanCosts(): (spans: readonly Span[]) => number[] {
    /** When everything so far had ended, also in earlier frames. */
    let doneAt = -Infinity;
    return (spans) => {
        const costs = spans.map(() => 0);
        const byEnd = [...spans.entries()].sort(([, a], [, b]) => a.end - b.end);
        for (const [index, { begin, end }] of byEnd) {
            costs[index] = Math.max(0, end - Math.max(begin, doneAt));
            doneAt = Math.max(doneAt, end);
        }
        return costs;
    };
}
