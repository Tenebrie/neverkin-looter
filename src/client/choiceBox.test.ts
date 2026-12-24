import { expect, it } from 'vitest';
import { pickByDigit } from './choiceBox.ts';

it('picks ten entries by the digits as they lie on a keyboard', () => {
    expect(['Digit1', 'Numpad2', 'Digit9', 'Digit0'].map(pickByDigit)).toEqual([0, 1, 8, 9]);
    expect(['KeyF', 'Enter', 'Digit10'].map(pickByDigit)).toEqual([
        undefined,
        undefined,
        undefined,
    ]);
});
