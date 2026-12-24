import { quoteWord, splitLine } from './commandLine.ts';
import type { Argument, Command, Vocabulary } from './defineCommand.ts';
import type { Suggestion } from './matching.ts';
import { findMatches } from './matching.ts';
import { describeUsage, getAvailable, isFlag, readName } from './runCommand.ts';

/** What could come where the cursor is. */
export interface Completion {
    /** The part of the line that a suggestion replaces. */
    from: number;
    to: number;
    /** The most likely first. */
    suggestions: readonly Suggestion[];
    /** How the command is typed, once it is known. */
    usage?: string;
    /** What can be typed here where nothing can be suggested, such as `a number from 1 to 3`. */
    expected?: string;
}

/** The command that is typed out, or the only one that starts like this. */
function findOnly<Named extends { name: string }>(
    typed: string,
    commands: readonly Named[],
): Named | undefined {
    if (typed === '') return undefined;
    const possible = commands.filter(({ name }) => name.startsWith(typed));
    return (
        commands.find(({ name }) => name === typed) ??
        (possible.length === 1 ? possible[0] : undefined)
    );
}

/** Works out what the word at the cursor could become. Pure, so it can be asked at every key. */
export function complete(
    line: string,
    cursor: number,
    commands: readonly Command<never>[],
    known: Vocabulary,
): Completion {
    const { words } = splitLine(line.slice(0, cursor));
    const last = words.at(-1);
    const isInWord = last !== undefined && last.end === cursor;
    const typed = isInWord ? last.text : '';
    // The rest of the word behind the cursor goes too.
    const rest = isInWord ? (/^\S*/.exec(line.slice(cursor))?.[0].length ?? 0) : 0;
    const place = { from: isInWord ? last.start : cursor, to: cursor + rest };
    const before = (isInWord ? words.slice(0, -1) : words).map(({ text }) => text);
    const available = getAvailable(commands, known);
    const [name, ...given] = before;

    if (name === undefined) {
        const asked = readName(typed);
        const options = available.map((one) => ({ value: one.name, note: one.help }));
        const meant = findOnly(asked, available);
        // Before the first letter or in the middle of a word, nobody has decided on one yet.
        if (!meant || rest > 0) return { ...place, suggestions: findMatches(asked, options) };
        // There is only one that it can become, so what comes after it can be taken right away.
        const next = complete(`${meant.name} `, meant.name.length + 1, commands, known);
        const own = meant.name === asked ? [] : [{ value: meant.name, note: meant.help }];
        const after = next.suggestions.map((one) => ({ ...one, of: meant.name }));
        return { ...next, ...place, suggestions: [...own, ...after] };
    }
    const command = available.find((one) => one.name === readName(name));
    if (!command) return { ...place, suggestions: [] };
    const usage = describeUsage(command);
    const { args, flags } = command;

    const offer = (argument: Argument<unknown>, positions: readonly string[]): Completion => {
        const options = argument.suggest?.(known, positions) ?? [];
        const expected = argument.describe?.(known);
        return {
            ...place,
            suggestions: findMatches(typed, options),
            usage,
            ...(expected !== undefined && { expected }),
        };
    };

    const positions: string[] = [];
    const used = new Set<string>();
    let open: Argument<unknown> | undefined;
    for (const word of given) {
        if (open) open = undefined;
        else if (isFlag(word)) {
            const flag = word.slice(2).split('=')[0] ?? '';
            const def = flags[flag];
            if (def && !def.isMany) used.add(flag);
            if (def && !def.isSwitch && !word.includes('=')) open = def;
        } else positions.push(word);
    }
    if (open) return offer(open, positions);

    const flagOptions = Object.entries(flags)
        .filter(([flag]) => !used.has(flag))
        .map(([flag, def]) => ({
            value: `--${flag}`,
            note: def.isSwitch ? '' : (def.describe?.(known) ?? `a ${def.label ?? flag}`),
        }));
    if (typed.startsWith('-')) {
        const suggestions = findMatches(typed, flagOptions);
        if (suggestions.length > 0) return { ...place, suggestions, usage };
    }
    const next = Object.values(args)[positions.length];
    if (!next) return { ...place, suggestions: findMatches(typed, flagOptions), usage };
    const offered = offer(next, positions);
    // What can be left out may be followed by a flag right away.
    if (!next.isOptional || typed !== '') return offered;
    return { ...offered, suggestions: [...offered.suggestions, ...flagOptions] };
}

/** The line with a suggestion taken, ready for the next word, and where the cursor goes. */
export function takeSuggestion(
    line: string,
    { from, to }: Pick<Completion, 'from' | 'to'>,
    { value, of }: Suggestion,
): { line: string; cursor: number } {
    const after = line.slice(to);
    const start = `${line.slice(0, from)}${of === undefined ? '' : `${of} `}${quoteWord(value)}`;
    const spaced = after.startsWith(' ') ? start : `${start} `;
    return { line: spaced + after, cursor: start.length + 1 };
}
