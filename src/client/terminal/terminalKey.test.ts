import { expect, it } from 'vitest';
import { isTerminalKey } from './terminalKey.ts';

const press = (code: string, key: string, more = {}) =>
    isTerminalKey({ code, key, metaKey: false, ctrlKey: false, altKey: false, ...more });

it('is the key left of 1 on any layout, and not the one beside left Shift', () => {
    expect(press('Backquote', '`')).toBe(true);
    expect(press('Backquote', '~')).toBe(true);
    // Nordic, German and Russian keyboards.
    for (const key of ['§', 'Dead', 'ё']) expect(press('Backquote', key)).toBe(true);
    // A Mac with an ISO keyboard, where the two are swapped.
    expect(press('IntlBackslash', '§')).toBe(true);
    expect(press('Backquote', '<')).toBe(false);
    // Beside left Shift elsewhere.
    for (const key of ['<', '\\']) expect(press('IntlBackslash', key)).toBe(false);
    // Such as switching windows on a Mac.
    expect(press('Backquote', '`', { metaKey: true })).toBe(false);
    expect(press('Digit1', '1')).toBe(false);
});
