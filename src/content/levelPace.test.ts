import { expect, it } from 'vitest';
import { getLevelAfter, getRiftsForLevel, getRiftsUntil } from './levelPace.ts';

it('takes half a rift for the first level, and the same three for each from level 10 on', () => {
    expect(getRiftsForLevel(1)).toBe(0.5);
    expect(getRiftsForLevel(10)).toBe(3);
    expect(getRiftsForLevel(57)).toBe(3);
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
