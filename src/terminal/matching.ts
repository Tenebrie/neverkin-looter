import { CommandError } from './commandError.ts';

/** Something that can be typed, and what it is. */
export interface Suggestion {
    value: string;
    /** The command it belongs to, if that isn't typed out yet. */
    of?: string;
    /** A few words about it, such as the name that players see. */
    note?: string;
}

/** Where the words inside a name start: `swarmRat` has `swarmRat` and `Rat`. */
const getParts = (name: string): string[] =>
    [...name.matchAll(/(?:^|[.\-_/ ])\w|[a-z0-9][A-Z]/g)].map(({ index, 0: found }) =>
        name.slice(index + found.length - 1).toLowerCase(),
    );

const isSubsequence = (wanted: string, name: string): boolean => {
    let at = 0;
    for (const letter of name) if (letter === wanted[at]) at++;
    return at === wanted.length;
};

/** How well a name matches what was typed, 0 being the best. Undefined if it doesn't. */
function rate(typed: string, { value, note = '' }: Suggestion): number | undefined {
    const wanted = typed.toLowerCase();
    const name = value.toLowerCase();
    if (value === typed) return 0;
    if (name === wanted) return 1;
    if (name.startsWith(wanted)) return 2;
    if (getParts(value).some((part) => part.startsWith(wanted))) return 3;
    if (name.includes(wanted)) return 4;
    if (getParts(note).some((part) => part.startsWith(wanted))) return 5;
    return isSubsequence(wanted, name) ? 6 : undefined;
}

/** Those that may be meant by what was typed so far, the most likely first. */
export function findMatches<Option extends Suggestion>(
    typed: string,
    options: readonly Option[],
): Option[] {
    return options
        .flatMap((option) => {
            const rating = rate(typed, option);
            return rating === undefined ? [] : [{ option, rating }];
        })
        .sort((a, b) => a.rating - b.rating)
        .map(({ option }) => option);
}

/** Matches worse than this are only suggested, never taken. */
const WORST_TAKEN = 4;
/** How many possibilities an error names. */
const MOST_NAMED = 12;

const list = (values: readonly string[]): string =>
    values.length > MOST_NAMED
        ? `${values.slice(0, MOST_NAMED).join(', ')} and ${values.length - MOST_NAMED} more`
        : values.join(', ');

/** The one that was meant, which part of its name is enough for. Throws if that isn't clear. */
export function findMeant(typed: string, options: readonly Suggestion[], what: string): Suggestion {
    const rated = findMatches(typed, options).map((option) => ({
        option,
        rating: rate(typed, option) ?? Infinity,
    }));
    const best = rated[0];
    if (typed === '' || !best || best.rating > WORST_TAKEN) {
        const close = rated.map(({ option }) => option.value);
        const possible = close.length > 0 && typed !== '' ? close : options.map((one) => one.value);
        const label = close.length > 0 && typed !== '' ? 'Did you mean' : 'Possible';
        throw new CommandError(`No ${what} is called "${typed}". ${label}: ${list(possible)}`);
    }
    const equal = rated.filter(({ rating }) => rating === best.rating);
    if (equal.length > 1) {
        const values = equal.map(({ option }) => option.value);
        throw new CommandError(`"${typed}" could be ${list(values)}`);
    }
    return best.option;
}
