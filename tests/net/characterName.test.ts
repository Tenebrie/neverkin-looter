import { expect, it } from 'vitest';
import { MAX_CHARACTER_NAME, toCharacterName } from '../../src/net/characterName.ts';

it.each([
    ['Wren', 'Wren'],
    ['  Ash Ketterling \n', 'Ash Ketterling'],
    ['<b>Bold</b>', '<b>Bold</b>'],
    ['Žofie 李', 'Žofie 李'],
    // One letter, however it was typed.
    ['e\u0301', '\u00e9'],
    ['🦌', '🦌'],
    ['🦌'.repeat(MAX_CHARACTER_NAME), '🦌'.repeat(MAX_CHARACTER_NAME)],
])('takes %j as a name', (typed, name) => {
    expect(toCharacterName(typed)).toBe(name);
});

it.each([
    ['nothing', ''],
    ['only space', ' \t\u3000 '],
    ['nothing to see', '\u200b\u200d'],
    ['a Hangul filler', '\u3164'],
    ['a blank Braille pattern', '\u2800'],
    ['too much', 'a'.repeat(MAX_CHARACTER_NAME + 1)],
    ['far too much', ' '.repeat(100_000) + 'a'],
    ['a line break', 'a\nb'],
    ['a line separator', 'a\u2028b'],
    ['a control character', 'a\u0000b'],
    ['half a character', 'a\ud83e'],
    ['a turn of the text around it', 'a\u202eb'],
])('refuses %s as a name', (_, typed) => {
    expect(toCharacterName(typed)).toBeUndefined();
});
