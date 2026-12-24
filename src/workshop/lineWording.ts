// An affix's line is made by code, so an edit of it only knows what it said for one value. The words
// of an edit are shown for other values too, by which of the numbers in them are the original's.

const NUMBER = /\d+(?:\.\d+)?/g;

const listNumbers = (text: string): string[] => text.match(NUMBER) ?? [];

/** The same for lines that only differ in their numbers. */
export const getLineShape = (line: string): string => line.replace(NUMBER, '#');

/**
 * What a line says after an edit from `from` to `to`: numbers of the original are what they are in
 * `line`, and new ones stay as typed. Undefined for a line that the edit isn't about.
 */
export function retellLine(
    { from, to }: { from: string; to: string },
    line: string,
): string | undefined {
    if (getLineShape(line) !== getLineShape(from)) return undefined;
    const [before, now] = [listNumbers(from), listNumbers(line)];
    const used = new Set<number>();
    return to.replace(NUMBER, (number) => {
        const free = before.findIndex((one, index) => one === number && !used.has(index));
        const index = free >= 0 ? free : before.indexOf(number);
        used.add(index);
        return now[index] ?? number;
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
