import { expect, test } from 'vitest';
import { approach } from './paintedScrolling.ts';

const run = (frames: number, seconds: number) => {
    const states = [{ away: -100, speed: 0 }];
    for (let frame = 0; frame < frames; frame++) {
        const { away, speed } = states.at(-1) ?? { away: 0, speed: 0 };
        states.push(approach(away, speed, seconds / frames));
    }
    return states.map(({ away }) => away);
};

test('a list speeds up, slows down and never goes too far', () => {
    const places = run(24, 0.2);
    const steps = places.slice(1).map((place, at) => place - (places[at] ?? 0));
    const fastest = steps.indexOf(Math.max(...steps));
    expect(fastest).toBeGreaterThan(0);
    expect(fastest).toBeLessThan(8);
    expect(Math.min(...steps)).toBeGreaterThan(0);
    expect(Math.max(...places)).toBeLessThan(0);
    expect(places.at(-1)).toBeGreaterThan(-3);
});

test('a list scrolls equally fast on every screen', () => {
    expect(run(6, 0.1).at(-1)).toBeCloseTo(run(24, 0.1).at(-1) ?? 0, 6);
});
