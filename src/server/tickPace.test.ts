import { expect, it } from 'vitest';
import { TICK_RATE } from '../sim/config.ts';
import { createPace } from './tickPace.ts';

it('makes up for a short delay, but skips what it can not catch up on', () => {
    const pace = createPace();
    const runAll = () => {
        let ticks = 0;
        while (pace.take()) ticks++;
        return ticks;
    };
    expect(pace.pass(0.5)).toBe(0);
    expect(runAll()).toBe(TICK_RATE / 2);
    expect(pace.pass(5)).toBe(4 * TICK_RATE);
    expect(runAll()).toBe(TICK_RATE);
    expect(pace.take()).toBe(false);
});
