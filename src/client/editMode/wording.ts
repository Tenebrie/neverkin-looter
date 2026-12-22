// How a text is told apart from its numbers, so that an edit changes the words and the numbers go on
// updating. A text is a row of runs of words with a value between each two, which may be spread over
// several elements, such as keywords and bold numbers.

/** The text of one node of the page, in the order they are read. */
export interface TextPart {
    text: string;
    /** All of it comes from the rules, such as a key or a share of attack damage. */
    isValue?: boolean;
    /** It looks different from the text around it, such as a keyword, so new words avoid it. */
    isMarked?: boolean;
}

/** What a part is made of: words, or a value that can't be changed. */
export interface Piece {
    text: string;
    isValue: boolean;
}

export interface Wording {
    /** The same for the same text with other numbers. */
    key: string;
    /** The words before, between and after the values, so always one more than those. */
    runs: string[];
    values: string[];
}

/** With its sign and `%`. Not within a word, such as the key F8. */
const NUMBER = /(?<![\p{L}\p{N}])[+\-−]?\d+(?:[.,]\d+)*%?/gu;
/** What changes as a whole: a word, space, or anything else by itself. */
const TOKEN = /\s+|[\p{L}\p{N}'’]+|[^\s\p{L}\p{N}]/gu;

/** Splits numbers off. */
export function splitPart({ text, isValue = false }: TextPart): Piece[] {
    if (isValue) return [{ text, isValue }];
    const pieces: Piece[] = [];
    let from = 0;
    for (const { 0: number, index } of text.matchAll(NUMBER)) {
        if (index > from) pieces.push({ text: text.slice(from, index), isValue: false });
        pieces.push({ text: number, isValue: true });
        from = index + number.length;
    }
    if (from < text.length) pieces.push({ text: text.slice(from), isValue: false });
    return pieces;
}

export function readWording(parts: readonly TextPart[]): Wording {
    const runs = [''];
    const values: string[] = [];
    for (const { text, isValue } of parts.flatMap(splitPart))
        if (isValue) {
            values.push(text);
            runs.push('');
        } else runs.push(`${runs.pop() ?? ''}${text}`);
    return { key: runs.join('{}'), runs, values };
}

/** Whether there is anything to reword. */
export const hasWords = ({ runs }: Pick<Wording, 'runs'>): boolean =>
    runs.some((run) => /\p{L}/u.test(run));

/** As people read it, with values in braces, such as `Deals {12} damage`. */
export const formatWording = (runs: readonly string[], values: readonly string[]): string =>
    runs.map((run, index) => (index === 0 ? run : `{${values[index - 1] ?? ''}}${run}`)).join('');

interface Token {
    text: string;
    /** The index of the part it is in. */
    part: number;
}

/** A run of words, with every part that could take more of them. */
interface Run {
    tokens: Token[];
    homes: number[];
}

function readRuns(parts: readonly TextPart[]): Run[] {
    let run: Run = { tokens: [], homes: [] };
    const runs = [run];
    parts.forEach((part, index) => {
        if (!part.isValue) run.homes.push(index);
        for (const { text, isValue } of splitPart(part))
            if (isValue) {
                run = { tokens: [], homes: part.isValue ? [] : [index] };
                runs.push(run);
            } else
                for (const token of text.match(TOKEN) ?? [])
                    run.tokens.push({ text: token, part: index });
    });
    return runs;
}

/**
 * Whether new words would have no plain part to go in, such as before a bold number that a text starts
 * with. Empty parts around it make room.
 */
export const lacksRoom = (parts: readonly TextPart[], to: readonly string[]): boolean =>
    readRuns(parts).some(
        ({ tokens, homes }, index) =>
            tokens.length === 0 &&
            (to[index] ?? '') !== '' &&
            homes.every((home) => parts[home]?.isMarked),
    );

/** How many tokens from `i` and `j` on are in both, in order, as `lengths[i][j]`. */
function measureShared(a: readonly string[], b: readonly string[]): number[][] {
    const lengths = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
    const at = (i: number, j: number) => lengths[i]?.[j] ?? 0;
    for (let i = a.length - 1; i >= 0; i--)
        for (let j = b.length - 1; j >= 0; j--)
            (lengths[i] ?? [])[j] =
                a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    return lengths;
}

/**
 * What each part says with the words of `to`, a run for each that the text has. Words that stay keep
 * their part, so that keywords still work, and new ones go where the words they replace were.
 */
export function reword(parts: readonly TextPart[], to: readonly string[]): Piece[][] {
    const result = parts.map((): Piece[] => []);
    const push = (part: number, piece: Piece) => {
        const pieces = result[part];
        const last = pieces?.at(-1);
        if (last && !last.isValue && !piece.isValue) last.text += piece.text;
        else pieces?.push({ ...piece });
    };
    const isPlain = (part: number) => !parts[part]?.isMarked;

    const writeRun = ({ tokens, homes }: Run, text: string) => {
        const words = text.match(TOKEN) ?? [];
        const shared = measureShared(
            tokens.map((token) => token.text),
            words,
        );
        const at = (i: number, j: number) => shared[i]?.[j] ?? 0;
        let [i, j] = [0, 0];
        let previous: Token | undefined;
        while (i < tokens.length || j < words.length) {
            let removed: Token | undefined;
            let added = '';
            while (
                (i < tokens.length || j < words.length) &&
                !(i < tokens.length && j < words.length && tokens[i]?.text === words[j])
            )
                if (j >= words.length || (i < tokens.length && at(i + 1, j) >= at(i, j + 1))) {
                    removed ??= tokens[i];
                    i++;
                } else {
                    added += words[j] ?? '';
                    j++;
                }
            const next = tokens[i];
            if (added !== '') {
                const [from, until] = [previous?.part ?? -1, next?.part ?? Infinity];
                const near = [
                    ...[previous, next].flatMap((token) => token?.part ?? []),
                    ...homes.filter((home) => home >= from && home <= until),
                ];
                const home = removed?.part ?? near.find(isPlain) ?? near[0];
                if (home !== undefined) push(home, { text: added, isValue: false });
            }
            if (!next) break;
            push(next.part, { text: next.text, isValue: false });
            previous = next;
            i++;
            j++;
        }
    };

    const runs = readRuns(parts);
    const values = parts.flatMap((part, index) =>
        splitPart(part).flatMap((piece) => (piece.isValue ? { piece, index } : [])),
    );
    runs.forEach((run, index) => {
        writeRun(run, to[index] ?? '');
        const value = values[index];
        if (value) push(value.index, value.piece);
    });
    return result;
}
