import { expect, it } from 'vitest';
import { createFrameCount } from './fpsCounter.ts';

it('says how many frames there are in a second, twice a second', () => {
    for (const rate of [30, 60, 120]) {
        const count = createFrameCount();
        const said = Array.from({ length: rate * 2 + 1 }, (_, frame) =>
            count((frame * 1000) / rate + 5000),
        ).filter((one) => one !== undefined);
        expect(said.length).toBeGreaterThanOrEqual(3);
        for (const one of said) expect(one).toBe(rate);
    }
});
