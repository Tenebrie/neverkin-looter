// What a playtester expected and what came of it, and what the misses have in common.

export interface DiaryEntry {
    /** Of the picture it ended with. */
    number: number;
    /** Seconds of play since the start, when it began and ended. */
    from: number;
    to: number;
    script: string;
    /** What it thought would be in the picture. */
    expect?: string;
    /** How many seconds it thought something would take, before it tried. */
    guess?: number;
    /** What it saw, said about the entry before. */
    saw?: string;
    /** How long it took in the end, about the last guess that has no answer yet. */
    took?: number;
}

export interface Miss {
    number: number;
    expect: string;
    guess: number;
    took: number;
    /** Above 1, it took longer than expected. */
    ratio: number;
}

/** Pairs each guess with the answer that followed. One without an answer, or a newer guess, is left. */
export function findMisses(entries: readonly DiaryEntry[]): Miss[] {
    const misses: Miss[] = [];
    let open: DiaryEntry | undefined;
    for (const entry of entries) {
        // The answer is about what came before, so it is read first.
        if (entry.took !== undefined && open?.guess !== undefined) {
            const { number, expect = '', guess } = open;
            misses.push({ number, expect, guess, took: entry.took, ratio: entry.took / guess });
            open = undefined;
        }
        if (entry.guess !== undefined) open = entry;
    }
    return misses;
}

/** The middle ratio and how many leaned each way, as single misses say nothing. */
export function summarizeMisses(misses: readonly Miss[]) {
    const ratios = misses.map(({ ratio }) => ratio).sort((a, b) => a - b);
    const middle = ratios.length / 2;
    const median =
        ratios.length === 0
            ? undefined
            : ((ratios[Math.ceil(middle) - 1] ?? 1) + (ratios[Math.floor(middle)] ?? 1)) / 2;
    return {
        median,
        slower: ratios.filter((ratio) => ratio > 1.15).length,
        faster: ratios.filter((ratio) => ratio < 0.87).length,
        count: ratios.length,
    };
}
