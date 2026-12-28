import { describe, expect, it } from 'vitest';
import { createOwnBars, getBarOpacity } from './shownBars.ts';

const resource = { value: 0.5, color: 0 };

describe('bars above actors', () => {
    it('show only where there is something to tell', () => {
        for (const bars of [{}, { barrier: 1 }, { barrier: 0.97 }, { claimed: 0 }, { resource }])
            expect(getBarOpacity({ health: 1, ...bars })).toBe(0);
        for (const bars of [
            ...[{ health: 0.5 }, { healthGhost: 0.9 }, { barrier: 0.4 }, { claimed: 0.5 }],
            { meter: { value: 0.2, color: 0 } },
        ])
            expect(getBarOpacity({ health: 1, ...bars })).toBe(1);
    });

    it('go with the dead', () => {
        expect(getBarOpacity({ health: 0, barrier: 0.4 })).toBe(0);
        expect(getBarOpacity({ health: 0, barsShown: 1 })).toBe(0);
    });
});

describe('our own bars', () => {
    const full = { health: 1, resource };
    it('are there at full health while they are needed, and fade in and out', () => {
        const own = createOwnBars();
        const first = own.update(full, true, 0.05);
        expect(first).toBeGreaterThan(0);
        expect(first).toBeLessThan(1);
        for (let i = 0; i < 10; i++) own.update(full, true, 0.05);
        expect(getBarOpacity({ ...full, barsShown: own.update(full, true, 0.05) })).toBe(1);
        expect(own.update(full, false, 0.05)).toBeLessThan(1);
        expect(own.update(full, false, 1)).toBe(0);
    });

    it('also show elsewhere as soon as there is something to tell', () => {
        const own = createOwnBars();
        expect(own.update(full, false, 1)).toBe(0);
        expect(own.update({ ...full, health: 0.7 }, false, 1)).toBe(1);
    });
});
