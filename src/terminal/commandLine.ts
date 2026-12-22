/** A word of a line, without its quotes, and where it is in the line. */
export interface Word {
    text: string;
    start: number;
    /** Just after its last character, or the quote that closes it. */
    end: number;
}

export interface SplitLine {
    words: Word[];
    /** The quote that was never closed, if any. */
    openQuote?: string;
}

/**
 * Splits a line into words as a shell does: at spaces, except inside quotes or after a backslash. A
 * `#` with a space after it starts a comment, so that colours such as `#ffc080` need no quotes.
 */
export function splitLine(line: string): SplitLine {
    const words: Word[] = [];
    let word: Word | undefined;
    let quote: string | undefined;
    for (let at = 0; at < line.length; at++) {
        const letter = line[at] ?? '';
        const isSpace = /\s/.test(letter);
        if (quote === undefined && isSpace) {
            word = undefined;
            continue;
        }
        if (!word) {
            if (letter === '#' && /^(\s|$)/.test(line.slice(at + 1))) break;
            word = { text: '', start: at, end: at };
            words.push(word);
        }
        if (letter === quote) quote = undefined;
        else if (quote === undefined && (letter === '"' || letter === "'")) quote = letter;
        else if (letter === '\\' && quote !== "'" && at + 1 < line.length) word.text += line[++at];
        else word.text += letter;
        word.end = at + 1;
    }
    return { words, ...(quote !== undefined && { openQuote: quote }) };
}

/** A word as it has to be typed, in quotes if it needs them. */
export const quoteWord = (word: string): string =>
    word === '' || /[\s"'\\]|^#$/.test(word) ? `"${word.replace(/["\\]/g, '\\$&')}"` : word;
