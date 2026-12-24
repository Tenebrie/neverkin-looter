import { describe, expect, it } from 'vitest';
import {
    editTemplate,
    listNumbers,
    mapNumbers,
    readTemplate,
    writeNumber,
} from '../../src/net/lineTemplate.ts';

const both = '+{50 of 110}% here, +{value}% there, for 4 s';

describe('a line of an affix as a template', () => {
    it('reads for any value, with what is fixed as it is', () => {
        expect(readTemplate(both, 110)).toBe('+50% here, +110% there, for 4 s');
        expect(readTemplate(both, 22)).toBe('+10% here, +22% there, for 4 s');
        expect(readTemplate('{1 of 3}', 2)).toBe('0.7');
        expect(readTemplate('{5 of 0}', 0)).toBe('5');
    });

    it('says which numbers go with the value', () => {
        expect(listNumbers(both, 110).map(({ text, rule }) => [text, rule])).toEqual([
            ['50', 'share'],
            ['110', 'value'],
            ['4', 'fixed'],
        ]);
        expect([
            writeNumber('5', 'fixed', 10),
            writeNumber('5', 'share', 10),
            writeNumber('10', 'value', 10),
        ]).toEqual(['5', '{5 of 10}', '{value}']);
    });

    it('takes what reads as the value for what was rolled, and any other number as it is', () => {
        expect(editTemplate('', 'Gain 12 armor for 3 s', 12)).toBe('Gain {value} armor for 3 s');
        expect(editTemplate('', 'Gain {value} armor', 12)).toBe('Gain {value} armor');
    });

    it('keeps each number as it goes while the words around it change', () => {
        const at = (value: number, edited: string) => editTemplate(both, edited, value);
        expect(at(110, 'Now +50% here,\n+110% there, for 4 s')).toBe(
            'Now +{50 of 110}% here,\n+{value}% there, for 4 s',
        );
        // Read at another level, nothing of it is lost by rounding.
        expect(at(140, '+63.6% now, +140% there, for 4 s')).toBe(
            '+{50 of 110}% now, +{value}% there, for 4 s',
        );
        // One more or one less leaves the others alone.
        expect(at(110, 'In 2 m: +50% here, +110% there, for 4 s')).toBe(`In 2 m: ${both}`);
        expect(at(110, '+110% there, for 4 s')).toBe('+{value}% there, for 4 s');
    });

    it('goes by what was chosen for a number that is typed anew, and else guesses again', () => {
        expect(editTemplate(both, '+5% here, +110% there, for 4 s', 110)).toBe(
            '+{5 of 110}% here, +{value}% there, for 4 s',
        );
        expect(editTemplate(both, '+50% here, +11% there, for 4 s', 110)).toBe(
            '+{50 of 110}% here, +11% there, for 4 s',
        );
        // Typing 18 letter by letter comes to what was rolled, unless that was chosen to be fixed.
        const typed = ['1', '18'].reduce((before, text) => editTemplate(before, text, 18), '');
        expect(typed).toBe('{value}');
        expect(editTemplate('18 of 6', '180 of 6', 18)).toBe('180 of 6');
        expect(editTemplate('18 m', '18 miles', 18)).toBe('18 miles');
    });

    it('comes out of an edit that changes nothing as it went in', () => {
        for (const value of [1, 7, 110, 137])
            for (const template of [both, 'No number', '{value} of {2 of 3} 1.5', '18 {value}'])
                expect(editTemplate(template, readTemplate(template, value), value)).toBe(template);
        expect(mapNumbers(both, 1, ({ source }) => source)).toBe(both);
    });
});
