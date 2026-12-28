import { expect, it } from 'vitest';
import type { FlightEnd } from '../../renderer.ts';
import { getTailPoint } from './ribbonTail.ts';

/** Shot along x from the middle, 10 metres far. */
const effect = { position: { x: 0, y: 0 }, facing: 0, radius: 10, height: 1.8 };
const place = (part: number, flown: number, ended?: FlightEnd) =>
    getTailPoint(
        effect,
        { part: flown, ...(ended && { ended }) },
        { ...{ part, side: 1, clock: 0, seed: 0 } },
    );
const landedFor = (seconds: number): FlightEnd => ({ seconds, how: 'landed', part: 0.5 });

it('hangs behind what it is tied to, no further back than where that came from', () => {
    const [head, , tip] = [0, 0.5, 1].map((part) => place(part, 0.5));
    expect(head?.[0]).toBeCloseTo(5);
    expect(tip?.[0]).toBeLessThan(3);
    for (const flown of [0.02, 0.1, 0.2]) expect(place(1, flown)[0]).toBeGreaterThanOrEqual(0);
});

it('catches up and sinks once that has hit someone, without a jump', () => {
    const [before, landing] = [place(1, 0.5), place(1, 0.5, landedFor(0))];
    before.forEach((value, axis) => expect(landing[axis]).toBeCloseTo(value));
    const later = place(1, 0.5, landedFor(0.4));
    expect(later[0]).toBeGreaterThan(landing[0] + 1);
    expect(later[1]).toBeLessThan(landing[1] - 0.3);
    // The other end stays where it hit.
    expect(place(0, 0.5, landedFor(0.4))[0]).toBeCloseTo(5);
});

it('stays tied to what goes out on its way', () => {
    const spent: FlightEnd = { seconds: 0.1, how: 'spent', part: 1 };
    for (const part of [0, 0.5, 1]) expect(place(part, 0.8, spent)).toEqual(place(part, 0.8));
});
