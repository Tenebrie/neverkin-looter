import { expect, it } from 'vitest';
import { getLevelAfter, getRiftsForLevel, getRiftsUntil } from './levelPace.ts';

it('takes a small part of a rift for the first level, and the same two for each from level 10 on', () => {
    // Of a rift with 60 to 130 monsters, about ten.
    expect(getRiftsForLevel(1)).toBe(0.12);
    // Whoever rushes is there in about 40 minutes.
    expect(getRiftsUntil(10)).toBeCloseTo(6.9, 1);
    expect(getRiftsForLevel(10)).toBe(2);
    expect(getRiftsForLevel(57)).toBe(2);
    for (let level = 1; level < 10; level++)
        expect(getRiftsForLevel(level + 1)).toBeGreaterThan(getRiftsForLevel(level));
});

it('reaches every level exactly when its rifts are cleared', () => {
    expect(getRiftsUntil(1)).toBe(0);
    for (const level of [2, 3, 9, 10, 11, 40]) {
        expect(getLevelAfter(getRiftsUntil(level))).toBe(level);
        expect(getLevelAfter(getRiftsUntil(level) - 0.01)).toBe(level - 1);
    }
});
