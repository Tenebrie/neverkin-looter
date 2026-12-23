import { expect, it } from 'vitest';
import { findMisses, summarizeMisses } from './playDiary.ts';

const at = { from: 0, to: 0, script: '' };

it('pairs each guess with the answer that follows it', () => {
    const misses = findMisses([
        { ...at, number: 1, expect: 'at the stairs', guess: 1 },
        { ...at, number: 2 },
        { ...at, number: 3, took: 2, guess: 4, expect: 'at the gate' },
        { ...at, number: 4, took: 2 },
        { ...at, number: 5, took: 9 },
    ]);
    expect(misses.map(({ number, ratio }) => [number, ratio])).toEqual([
        [1, 2],
        [3, 0.5],
    ]);
    expect(summarizeMisses(misses)).toEqual({ median: 1.25, slower: 1, faster: 1, count: 2 });
});

it('has nothing to say without guesses', () => {
    expect(summarizeMisses(findMisses([]))).toMatchObject({ median: undefined, count: 0 });
});
