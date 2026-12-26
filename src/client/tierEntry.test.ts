import { expect, it } from 'vitest';
import { slideLevel } from './tierEntry.ts';

it('slides between the levels that are open, and stays where it is otherwise', () => {
    const levels = [6, 7, 8].map((value) => ({ value, note: '', isOpen: value < 8 }));
    expect(slideLevel(levels, 0, 1)).toBe(1);
    expect(slideLevel(levels, 1, 1)).toBe(1);
    expect(slideLevel(levels, 1, -5)).toBe(0);
    expect(slideLevel(levels, 0, 0)).toBe(0);
});
