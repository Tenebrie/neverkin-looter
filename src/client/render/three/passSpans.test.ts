import { expect, it } from 'vitest';
import { createSpanCosts } from './passSpans.ts';

it('counts what passes do at the same time once, also from one frame to the next', () => {
    const getCosts = createSpanCosts();
    // Three blurs that all begin at once, and wait for each other.
    const blurs = [3, 5, 6].map((end) => ({ begin: 2, end }));
    expect(getCosts([{ begin: 0, end: 2 }, ...blurs])).toEqual([2, 1, 2, 1]);
    // A pause, and one given first that ended last.
    expect(getCosts([{ begin: 5, end: 7 }])).toEqual([1]);
    expect(
        getCosts([
            { begin: 10, end: 14 },
            { begin: 11, end: 12 },
        ]),
    ).toEqual([2, 1]);
});
