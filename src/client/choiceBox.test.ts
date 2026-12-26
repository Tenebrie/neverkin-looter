import { expect, it } from 'vitest';
import { moveChoice, pickByDigit } from './choiceBox.ts';

it('picks ten entries by the digits as they lie on a keyboard', () => {
    expect(['Digit1', 'Numpad2', 'Digit9', 'Digit0'].map(pickByDigit)).toEqual([0, 1, 8, 9]);
    expect(['KeyF', 'Enter', 'Digit10'].map(pickByDigit)).toEqual([
        undefined,
        undefined,
        undefined,
    ]);
});

it('moves between the entries, and above them only if there is something', () => {
    expect(moveChoice('ArrowUp', 0, 3)).toBe(0);
    expect(moveChoice('ArrowUp', 0, 3, -1)).toBe(-1);
    expect(moveChoice('ArrowDown', -1, 3, -1)).toBe(0);
    expect(moveChoice('ArrowDown', 2, 3)).toBe(2);
    expect(moveChoice('KeyF', 1, 3)).toBeUndefined();
});
