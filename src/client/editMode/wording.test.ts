import { describe, expect, it } from 'vitest';
import type { TextPart } from './wording.ts';
import { formatWording, hasWords, lacksRoom, readWording, reword } from './wording.ts';

const plain = (text: string): TextPart => ({ text });
const marked = (text: string): TextPart => ({ text, isMarked: true });
const value = (text: string): TextPart => ({ text, isValue: true });

/** What each part says once the text reads `to`, with `{}` where its values go. */
const rewordTo = (parts: readonly TextPart[], to: string) =>
    reword(parts, to.split('{}')).map((pieces) => pieces.map(({ text }) => text).join(''));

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
        expect(rewordTo([plain('Deals 12 damage for 3 s')], 'Hurts for {} over {} s')).toEqual([
            'Hurts for 12 over 3 s',
        ]);
        expect(rewordTo([plain('Deals 99 damage for 1 s')], 'Hurts for {} over {} s')).toEqual([
            'Hurts for 99 over 1 s',
        ]);
    });

    it('changes nothing with the same words', () => {
        const parts = [plain('Hits '), marked('3'), plain(' foes and leaves '), marked('Burning')];
        expect(rewordTo(parts, 'Hits {} foes and leaves Burning')).toEqual(
            parts.map(({ text }) => text),
        );
    });

    it('leaves keywords that stay in their element', () => {
        const parts = [plain('Hits leave '), marked('Burning'), plain(' behind.')];
        expect(rewordTo(parts, 'Whoever is hit gets Burning for a while.')).toEqual([
            'Whoever is hit gets ',
            'Burning',
            ' for a while.',
        ]);
    });

    it('puts a new name for a keyword in its element', () => {
        const parts = [plain('More '), marked('Precision'), plain(' helps')];
        expect(rewordTo(parts, 'More Accuracy helps')).toEqual(['More ', 'Accuracy', ' helps']);
    });

    it('always adds up to the new text, whatever changed', () => {
        const parts = [marked('Fire'), plain(' and '), marked('12'), plain(' x '), value('(5%)')];
        for (const to of ['{}{}', 'a {} b {} c', 'and Fire {}Fire x{} x', ' {} x {}!']) {
            const values = ['12', '(5%)'];
            const expected = to.replace(/\{\}/g, () => values.shift() ?? '');
            // As the page makes room for words after the last value.
            expect(rewordTo([...parts, plain('')], to).join('')).toBe(expected);
        }
    });

    it('says when new words need a part of their own', () => {
        const parts = [marked('12'), plain(' damage')];
        expect(lacksRoom(parts, ['', ' harm'])).toBe(false);
        expect(lacksRoom(parts, ['Deals ', ' damage'])).toBe(true);
        expect(lacksRoom([plain(''), ...parts], ['Deals ', ' damage'])).toBe(false);
        expect(rewordTo([plain(''), ...parts], 'Deals {} damage')).toEqual([
            'Deals ',
            '12',
            ' damage',
        ]);
    });
});

it('reads as text with its values in braces', () => {
    expect(formatWording(['Deals ', ' damage'], ['12'])).toBe('Deals {12} damage');
});
