import type { Change } from '../net/workshopChanges.ts';
import { listNumbers, mapNumbers, writeNumber } from '../net/lineTemplate.ts';

// An affix's line is made by code, so that only its words for one value or another are known. Which of
// its numbers go with the value shows by comparing two of them.

const NUMBER = /\d+(?:\.\d+)?/g;

const listTexts = (line: string): string[] => line.match(NUMBER) ?? [];

/** The same for lines that only differ in their numbers. */
export const getLineShape = (line: string): string => line.replace(NUMBER, '#');

/** A line as a template, see `lineTemplate.ts`: what it says for `value`, and for another one. */
export function toTemplate(line: string, other: string | undefined, value: number): string {
    const others = other !== undefined && getLineShape(other) === getLineShape(line);
    const texts = others ? listTexts(other) : [];
    return mapNumbers(line, value, ({ text }, index) => {
        // Without another to compare with, what reads as the value most likely is that.
        const isRolled = others ? texts[index] !== text : text === `${value}`;
        if (!isRolled) return text;
        return writeNumber(text, text === `${value}` ? 'value' : 'share', value);
    });
}

type Rewording = Pick<Extract<Change, { type: 'text' }>, 'from' | 'text' | 'value'>;

/**
 * What a line says after a rewording, where the affix comes to `value` now. Undefined for a line that the
 * rewording isn't about.
 */
export function retellLine(
    { from, text, value: before }: Rewording,
    line: string,
    value: number,
): string | undefined {
    if (getLineShape(line) !== getLineShape(from)) return undefined;
    const [was, now] = [listTexts(from), listTexts(line)];
    const read = listNumbers(text, value);
    return mapNumbers(text, before, (number, index) => {
        if (number.rule === 'fixed') return number.text;
        // As the code works it out, which may be something else than a share of the value.
        const same = was.findIndex((one, at) => one === number.text && now[at] !== one);
        return now[same] ?? read[index]?.text ?? number.text;
    });
}

/** A text without its marks, such as those of `[[low health]]` and `*Revenge:*`. */
export const readPlain = (text: string): string =>
    text
        .replaceAll('*', '')
        .replace(
            /\[\[(?:([^\]|]+)\|)?([^\]]+)\]\]/g,
            (_, shown: string | undefined, word: string) => shown ?? word,
        );
