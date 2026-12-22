// How a text is told apart from its numbers, so that an edit changes the words and the numbers go on
// updating. A text is a row of words and values, which may be spread over several elements, such as
// keywords and bold numbers.

/** The text of one node of the page, in the order they are read. */
export interface TextPart {
    text: string;
    /** All of it comes from the rules, such as a key or a share of attack damage. */
    isValue?: boolean;
    /** It looks different from the text around it, such as a keyword, so new words avoid it. */
    isMarked?: boolean;
}

/**
 * What a text says: words, and between them its values, by their place among those that the original
 * has. So `['Hits for ', 1]` is about the second value of the original, whatever that is now.
 */
export type Content = readonly (string | number)[];

export interface Wording {
    /** The same for the same text with other numbers. */
    key: string;
    content: Content;
    values: string[];
}

/** A stretch of a text as it is shown. */
export interface Piece {
    text: string;
    /** Which value it is, if it is one. */
    value?: number;
    /** The part whose element it is in, if that looks different from the text around it. */
    part?: number;
}

/** With its sign and `%`. Not within a word, such as the key F8. */
const NUMBER = /(?<![\p{L}\p{N}])[+\-−]?\d+(?:[.,]\d+)*%?/gu;
/** What changes as a whole: a word, space, or anything else by itself. */
const TOKEN = /\s+|[\p{L}\p{N}'’]+|[^\s\p{L}\p{N}]/gu;

/** Joins words that follow each other, and leaves out empty ones. */
export function joinWords(content: Content): Content {
    const joined: (string | number)[] = [];
    for (const one of content) {
        const last = joined.at(-1);
        if (typeof one === 'string' && typeof last === 'string') joined.splice(-1, 1, last + one);
        else if (one !== '') joined.push(one);
    }
    return joined;
}

/** Splits numbers off, which are at the odd places. */
function splitNumbers(text: string): string[] {
    const split: string[] = [];
    let from = 0;
    for (const { 0: number, index } of text.matchAll(NUMBER)) {
        split.push(text.slice(from, index), number);
        from = index + number.length;
    }
    return [...split, text.slice(from)];
}

/** A word or value of a text, and which part it is in. */
interface Token extends Piece {
    part: number;
}

function readTokens(parts: readonly TextPart[]): Token[] {
    let values = 0;
    return parts.flatMap(({ text, isValue }, part): Token[] => {
        if (isValue) return [{ text, value: values++, part }];
        return splitNumbers(text).flatMap((split, index): Token[] =>
            index % 2 === 1
                ? [{ text: split, value: values++, part }]
                : (split.match(TOKEN) ?? []).map((word) => ({ text: word, part })),
        );
    });
}

export function readWording(parts: readonly TextPart[]): Wording {
    const tokens = readTokens(parts);
    const content = joinWords(tokens.map(({ text, value }) => value ?? text));
    return {
        key: content.map((one) => (typeof one === 'number' ? '{}' : one)).join(''),
        content,
        values: tokens.flatMap(({ text, value }) => (value === undefined ? [] : text)),
    };
}

/** Whether there is anything to reword. */
export const hasWords = ({ content }: Pick<Wording, 'content'>): boolean =>
    content.some((one) => typeof one === 'string' && /\p{L}/u.test(one));

/** Whether nothing of a text is left. */
export const isEmptied = (content: Content): boolean =>
    content.every((one) => typeof one === 'string' && one.trim() === '');

export const isSameContent = (one: Content, other: Content): boolean =>
    JSON.stringify(joinWords(one)) === JSON.stringify(joinWords(other));

/** As people read it, with values in braces, such as `Deals {12} damage`. */
export const formatContent = (content: Content, values: readonly string[]): string =>
    content.map((one) => (typeof one === 'number' ? `{${values[one] ?? ''}}` : one)).join('');

/** The values of the original that a new text leaves out. */
export const getLeftOut = (content: Content, values: readonly string[]): string[] =>
    values.filter((_, index) => !content.includes(index));

/** How many tokens from `i` and `j` on are in both, in order, as `lengths[i][j]`. */
function measureShared(a: readonly Piece[], b: readonly Piece[]): number[][] {
    const lengths = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
    const at = (i: number, j: number) => lengths[i]?.[j] ?? 0;
    for (let i = a.length - 1; i >= 0; i--)
        for (let j = b.length - 1; j >= 0; j--)
            (lengths[i] ?? [])[j] = isSame(a[i], b[j])
                ? at(i + 1, j + 1) + 1
                : Math.max(at(i + 1, j), at(i, j + 1));
    return lengths;
}

const isSame = (a: Piece | undefined, b: Piece | undefined): boolean =>
    a !== undefined && b !== undefined && a.value === b.value && a.text === b.text;

/**
 * A text with other content. Words that stay keep their element, so that keywords still work, and so do
 * words in place of others in it. Values keep theirs wherever they go.
 */
export function reword(parts: readonly TextPart[], content: Content): Piece[] {
    const old = readTokens(parts);
    const values = old.filter(({ value }) => value !== undefined);
    const wanted = content.flatMap((one): Piece[] =>
        typeof one === 'number'
            ? [{ text: values[one]?.text ?? '', value: one }]
            : (one.match(TOKEN) ?? []).map((text) => ({ text })),
    );
    const shared = measureShared(old, wanted);
    const at = (i: number, j: number) => shared[i]?.[j] ?? 0;
    const getMark = (part: number | undefined) =>
        part !== undefined && (parts[part]?.isMarked || parts[part]?.isValue) ? part : undefined;

    const result: Piece[] = [];
    const push = ({ text, value }: Piece, mark: number | undefined) => {
        const part = value === undefined ? mark : getMark(values[value]?.part);
        const last = result.at(-1);
        if (last && last.value === undefined && value === undefined && last.part === part)
            last.text += text;
        else
            result.push({
                text,
                ...(value !== undefined && { value }),
                ...(part !== undefined && { part }),
            });
    };
    let [i, j] = [0, 0];
    while (i < old.length || j < wanted.length) {
        const previous = old[i - 1];
        const removed: Token[] = [];
        const added: Piece[] = [];
        while ((i < old.length || j < wanted.length) && !isSame(old[i], wanted[j])) {
            const [gone, come] = [old[i], wanted[j]];
            if (gone && (!come || at(i + 1, j) >= at(i, j + 1))) {
                removed.push(gone);
                i++;
            } else if (come) {
                added.push(come);
                j++;
            }
        }
        const next = old[i];
        // In place of words in one element, or between them.
        const around = removed.length > 0 ? removed : [previous, next];
        const [home] = around;
        const mark = around.every((one) => one?.part === home?.part && one?.value === undefined)
            ? getMark(home?.part)
            : undefined;
        for (const one of added)
            push(one, mark !== undefined && parts[mark]?.isValue ? undefined : mark);
        if (next && j < wanted.length) push(next, getMark(next.part));
        i++;
        j++;
    }
    return result;
}

/** Stretches in the same element together, in order. Each value that is an element is by itself. */
export function groupPieces(
    parts: readonly TextPart[],
    pieces: readonly Piece[],
): { part: number | undefined; pieces: Piece[] }[] {
    const groups: { part: number | undefined; pieces: Piece[] }[] = [];
    for (const piece of pieces) {
        const { part } = piece;
        const last = groups.at(-1);
        const isAlone = part !== undefined && parts[part]?.isValue;
        if (last && last.part === part && !isAlone) last.pieces.push(piece);
        else groups.push({ part, pieces: [piece] });
    }
    return groups;
}
