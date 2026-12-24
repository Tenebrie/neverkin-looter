// The lines of an affix as the item workshop keeps them: as they read, with every number that goes with
// what the affix rolled marked. `{value}` is that itself, and `{50 of 110}` reads 50 where that is 110, and
// as much more or less where it isn't. Every other number is what it says.

const TOKEN = /\{value\}|\{(\d+(?:\.\d+)?) of (\d+(?:\.\d+)?)\}/;
const NUMBER = /\d+(?:\.\d+)?/;
const PIECES = new RegExp(`${TOKEN.source}|${NUMBER.source}`, 'g');

/** How a number in a line goes: as it is, as what was rolled, or as a share of that. */
export type NumberRule = 'fixed' | 'value' | 'share';

export interface LineNumber {
    /** As a template has it, such as `{value}`. */
    source: string;
    /** As it reads for a value. */
    text: string;
    rule: NumberRule;
}

/** As tooltips write numbers. */
const write = (value: number): string => `${Number(value.toFixed(1))}`;

const readNumber = (source: string, value: number): LineNumber => {
    if (source === '{value}') return { source, text: write(value), rule: 'value' };
    const [, part, whole] = TOKEN.exec(source) ?? [];
    if (part === undefined) return { source, text: source, rule: 'fixed' };
    const share = Number(whole) === 0 ? 1 : value / Number(whole);
    return { source, text: write(Number(part) * share), rule: 'share' };
};

/** Every number in a template, in order, as it reads for a value. */
export const listNumbers = (template: string, value: number): LineNumber[] =>
    (template.match(PIECES) ?? []).map((source) => readNumber(source, value));

/** What a template reads as for a value. */
export const readTemplate = (template: string, value: number): string =>
    mapNumbers(template, value, ({ text }) => text);

/** What marks a number that reads so while the affix has this value. */
export function writeNumber(text: string, rule: NumberRule, value: number): string {
    if (rule === 'fixed') return text;
    // Nothing is a share of nothing.
    return rule === 'value' || value === 0 ? '{value}' : `{${text} of ${write(value)}}`;
}

/** A template with another source for each of its numbers. */
export function mapNumbers(
    template: string,
    value: number,
    toSource: (number: LineNumber, index: number) => string,
): string {
    let index = 0;
    return template.replace(PIECES, (source) => toSource(readNumber(source, value), index++));
}

/** A number that nothing was said about: what an affix rolled if it reads as that, or else what it says. */
const guessNumber = (text: string, value: number): string =>
    writeNumber(text, text === write(value) ? 'value' : 'fixed', value);

/**
 * The template that a text becomes by being edited, where the one before read as `value` has it. Numbers
 * that were there go on as they did, exactly, also one that is typed anew where one was chosen to roll.
 */
export function editTemplate(before: string, edited: string, value: number): string {
    const old = listNumbers(before, value);
    const texts = (edited.match(PIECES) ?? []).map((source) => readNumber(source, value).text);
    let start = 0;
    while (start < old.length && start < texts.length && old[start]?.text === texts[start]) start++;
    let end = 0;
    while (
        end < old.length - start &&
        end < texts.length - start &&
        old.at(-1 - end)?.text === texts.at(-1 - end)
    )
        end++;
    const isSameCount = old.length === texts.length;
    return mapNumbers(edited, value, ({ source }, index) => {
        // Whoever knows the marks may type them.
        if (source.startsWith('{')) return source;
        if (index < start) return old[index]?.source ?? source;
        const fromEnd = texts.length - index;
        if (fromEnd <= end) return old.at(-fromEnd)?.source ?? source;
        const replaced = isSameCount ? old[index] : undefined;
        // Only what differs from the guess was chosen.
        if (!replaced || replaced.source === guessNumber(replaced.text, value))
            return guessNumber(source, value);
        return writeNumber(source, replaced.rule, value);
    });
}
