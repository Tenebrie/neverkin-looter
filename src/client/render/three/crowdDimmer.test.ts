import { expect, it } from 'vitest';
import { createCrowdDimmer } from './markPresence.ts';

/** How bright each of so many marks is, after two seconds. */
const settle = (stage: { clock: number }, dim: () => number, count: number): number => {
    let bright = 0;
    for (let frame = 0; frame < 120; frame++) {
        stage.clock += 1 / 60;
        for (let mark = 0; mark < count; mark++) bright = dim();
    }
    return bright;
};

it('a crowd of marks shines about as much in all as a few of them', () => {
    const stage = { clock: 0 };
    const dim = createCrowdDimmer(stage, 8);
    expect(settle(stage, dim, 8)).toBeCloseTo(1);
    expect(settle(stage, dim, 80)).toBeCloseTo(0.1, 1);
    expect(settle(stage, dim, 1)).toBeCloseTo(1, 1);
});

it('one more or less is no jump', () => {
    const stage = { clock: 0 };
    const dim = createCrowdDimmer(stage, 8);
    const before = settle(stage, dim, 16);
    stage.clock += 1 / 60;
    for (let mark = 0; mark < 40; mark++) dim();
    stage.clock += 1 / 60;
    expect(before - dim()).toBeLessThan(0.05);
});
