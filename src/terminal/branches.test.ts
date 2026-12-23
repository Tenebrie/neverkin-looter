import { expect, it } from 'vitest';
import { describeAge } from './branches.ts';

it('says when a build was made, and how long ago that is', () => {
    const committedAt = new Date(2026, 11, 23, 9, 5).getTime();
    const after = (minutes: number) =>
        describeAge({ name: 'main', committedAt }, committedAt + minutes * 60_000);
    expect(after(0)).toBe('23 Dec 09:05, just now');
    expect(after(5)).toBe('23 Dec 09:05, 5 min ago');
    expect(after(3 * 60 + 50)).toBe('23 Dec 09:05, 3 h ago');
    expect(after(49 * 60)).toBe('23 Dec 09:05, 2 d ago');
    // From a `play` that was started before it knew.
    expect(describeAge({ name: 'main' })).toBe('branch');
});
