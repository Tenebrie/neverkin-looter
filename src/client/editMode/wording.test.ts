import { describe, expect, it } from 'vitest';
import type { TextPart } from './wording.ts';
import type { Content } from './wording.ts';
import { formatContent, getLeftOut, hasWords, readWording, reword } from './wording.ts';

const plain = (text: string): TextPart => ({ text });
const marked = (text: string): TextPart => ({ text, isMarked: true });
const value = (text: string): TextPart => ({ text, isValue: true });

/** The stretches of a text with other content, with the part whose element each is in. */
const show = (parts: readonly TextPart[], content: Content) =>
    reword(parts, content).map(({ text, part }) => (part === undefined ? text : [part, text]));
const read = (parts: readonly TextPart[], content: Content) =>
    reword(parts, content)
        .map(({ text }) => text)
        .join('');

describe('the key of a text', () => {
    it('is the same with other numbers', () => {
        const read = (text: string) => readWording([plain(text)]).key;
        expect(read('Deals 12 damage for 3 s')).toBe('Deals {} damage for {} s');
        expect(read('Deals 7 damage for 2.5 s')).toBe(read('Deals 12 damage for 3 s'));
        expect(read('+15% haste')).toBe(read('-3% haste'));
        expect(read('Costs 1,200')).toBe('Costs {}');
        expect(read('10–40 damage')).toBe('{}–{} damage');
    });

    it('is the same however the text is split into elements', () => {
        const split = [plain('Deals '), marked('12'), plain(' burning '), marked('damage')];
        expect(readWording(split).key).toBe(readWording([plain('Deals 9 burning damage')]).key);
    });

    it('differs with other words', () => {
        const [one, other] = ['1 target', '2 targets'].map(
            (text) => readWording([plain(text)]).key,
        );
        expect(one).not.toBe(other);
    });

    it('takes digits within a word as part of it', () => {
        expect(readWording([plain('F8 reports')]).values).toEqual([]);
    });

    it('takes a whole part as one value where it comes from the rules', () => {
        const parts = [plain('Deals 12 '), value('(110% )'), plain(' damage')];
        const { key, values } = readWording(parts);
        expect(key).toBe('Deals {} {} damage');
        expect(values).toEqual(['12', '(110% )']);
    });

    it('has no words with only numbers and signs', () => {
        expect(hasWords(readWording([plain('12 / 40')]))).toBe(false);
        expect(hasWords(readWording([value('Shift')]))).toBe(false);
        expect(hasWords(readWording([plain('12 s')]))).toBe(true);
    });
});

describe('rewording', () => {
    it('keeps the numbers a text has now', () => {
        const now = ['Hurts for ', 0, ' over ', 1, ' s'];
        expect(read([plain('Deals 12 damage for 3 s')], now)).toBe('Hurts for 12 over 3 s');
        expect(read([plain('Deals 99 damage for 1 s')], now)).toBe('Hurts for 99 over 1 s');
    });

    it('changes nothing with the same content', () => {
        const parts = [plain('Hits '), marked('3'), plain(' foes and leaves '), marked('Burning')];
        expect(show(parts, readWording(parts).content)).toEqual([
            'Hits ',
            [1, '3'],
            ' foes and leaves ',
            [3, 'Burning'],
        ]);
    });

    it('leaves keywords that stay in their element', () => {
        const parts = [plain('Hits leave '), marked('Burning'), plain(' behind.')];
        expect(show(parts, ['Whoever is hit gets Burning for a while.'])).toEqual([
            'Whoever is hit gets ',
            [1, 'Burning'],
            ' for a while.',
        ]);
    });

    it('puts a new name for a keyword in its element', () => {
        const parts = [plain('More '), marked('Precision'), plain(' helps')];
        expect(show(parts, ['More Accuracy helps'])).toEqual(['More ', [1, 'Accuracy'], ' helps']);
        expect(show([marked('Attack damage')], ['Weapon might'])).toEqual([[0, 'Weapon might']]);
    });

    it('lets values be left out and moved, in the elements they had', () => {
        const parts = [marked('12'), plain(' x '), value('(5%)'), plain(' for 3 s')];
        expect(show(parts, ['For ', 2, ' s: ', 1, ' of ', 0])).toEqual([
            ...['For ', '3', ' s: '],
            [2, '(5%)'],
            ' of ',
            [0, '12'],
        ]);
        expect(read(parts, ['Nothing'])).toBe('Nothing');
        expect(read(parts, [])).toBe('');
        expect(getLeftOut(['Only ', 1], ['12', '(5%)', '3'])).toEqual(['12', '3']);
    });

    it('takes typed numbers as words', () => {
        expect(read([plain('Deals 12 damage')], ['Deals 40 damage, then ', 0])).toBe(
            'Deals 40 damage, then 12',
        );
    });

    it('always adds up to the new text, whatever changed', () => {
        const parts = [marked('Fire'), plain(' and '), marked('12'), plain(' x '), value('(5%)')];
        const contents: Content[] = [
            [0, 1],
            ['a ', 0, ' b ', 1, ' c'],
            [1, 'and Fire ', 0, 'Fire x\n', 1, ' x'],
            ['Fire', 0, ' x '],
        ];
        for (const content of contents) {
            const values = ['12', '(5%)'];
            const expected = content.map((one) => (typeof one === 'number' ? values[one] : one));
            expect(read(parts, content)).toBe(expected.join(''));
        }
    });
});

it('reads as text with its values in braces', () => {
    expect(formatContent(['Deals ', 0, ' damage in 3 s'], ['12'])).toBe('Deals {12} damage in 3 s');
});
