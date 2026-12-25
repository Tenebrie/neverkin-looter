import { expect, it } from 'vitest';
import { createFrameLimiter } from './frameRate.ts';

/** How many frames are drawn in ten seconds on a screen of this rate, whose frames are a little uneven. */
function countFrames(screen: number, limit: number) {
    const isDue = createFrameLimiter();
    let count = 0;
    for (let i = 0; i < screen * 10; i++)
        if (isDue((i * 1000) / screen + (i % 3) * 0.2, limit)) count++;
    return count / 10;
}

it.each([
    [120, 60, 60],
    [120, 30, 30],
    [165, 60, 60],
    [240, 144, 144],
    [60, 144, 60],
    [120, Infinity, 120],
])('draws on a screen of %i Hz with a limit of %d at %i', (screen, limit, expected) => {
    expect(Math.abs(countFrames(screen, limit) - expected)).toBeLessThan(1);
});
