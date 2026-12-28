import { expect, it } from 'vitest';
import { createTimeSlices } from './timeSlices.ts';

it('pauses each time the work has gone on for long enough, and only then', async () => {
    let [clock, pauses] = [0, 0];
    const slices = createTimeSlices(
        () => clock,
        () => {
            pauses++;
            // Others take their time, which isn't ours.
            clock += 50;
            return Promise.resolve();
        },
    );
    for (let i = 0; i < 40; i++) {
        clock += 0.5;
        await slices.rest();
    }
    expect(pauses).toBeGreaterThanOrEqual(5);
    expect(pauses).toBeLessThanOrEqual(8);
});
