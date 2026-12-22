import { splitLine } from './commandLine.ts';
import { CommandError } from './commandError.ts';
import type { Argument, Arguments, Command, Vocabulary } from './defineCommand.ts';
import { findMeant } from './matching.ts';

export const isFlag = (word: string): boolean => word.startsWith('--') && word.length > 2;

const labelOf = (name: string, { label = name }: Argument<unknown>): string => label;

/** How a command is typed, such as `level <level>` or `spawn <monster> [rank] [--count <units>]`. */
export function describeUsage({ name, args, flags }: Command<never>): string {
    const positions = Object.entries(args).map(([arg, def]) =>
        def.isOptional ? `[${labelOf(arg, def)}]` : `<${labelOf(arg, def)}>`,
    );
    const named = Object.entries(flags).map(([flag, def]) => {
        const value = def.isSwitch ? '' : ` <${labelOf(flag, def)}>`;
        return `[--${flag}${value}]${def.isMany ? '...' : ''}`;
    });
    return [name, ...positions, ...named].join(' ');
}

export const getAvailable = <Context>(
    commands: readonly Command<Context>[],
    known: Vocabulary,
): Command<Context>[] => commands.filter(({ isAvailable }) => isAvailable?.(known) ?? true);

/** The name of a command as it was typed. A slash before it is fine, out of habit from elsewhere. */
export const readName = (word: string): string => word.replace(/^\//, '').toLowerCase();

/** Finds a command by its name. A part of it isn't enough, so that no typo runs another. */
export function findCommand<Context>(
    name: string,
    commands: readonly Command<Context>[],
): Command<Context> {
    const found = commands.find((command) => command.name === readName(name));
    if (found) return found;
    const options = commands.map((command) => ({ value: command.name }));
    let guess: string | undefined;
    try {
        guess = findMeant(readName(name), options, 'command').value;
    } catch {
        // Nothing comes close.
    }
    const hint = guess === undefined ? 'Try help for a list' : `Did you mean ${guess}?`;
    throw new CommandError(`There is no command "${name}". ${hint}`);
}

function readFlag(word: string, flags: Arguments): { name: string; inline?: string } {
    const [, typed = '', inline] = /^--([^=]*)(?:=(.*))?$/s.exec(word) ?? [];
    if (!Object.hasOwn(flags, typed)) {
        const names = Object.keys(flags).map((flag) => `--${flag}`);
        const possible = names.length > 0 ? `Possible: ${names.join(', ')}` : 'It has none';
        throw new CommandError(`There is no flag --${typed}. ${possible}`);
    }
    return { name: typed, ...(inline !== undefined && { inline }) };
}

/** Turns the words after a command's name into the values it takes. */
export function readValues(
    command: Command<never>,
    words: readonly string[],
    known: Vocabulary,
): Record<string, unknown> {
    const { args, flags } = command;
    const values: Record<string, unknown> = {};
    for (const [name, { isMany }] of Object.entries(flags)) if (isMany) values[name] = [];
    const left = Object.entries(args);
    const usage = () => `Usage: ${describeUsage(command)}`;
    for (let at = 0; at < words.length; at++) {
        const word = words[at] ?? '';
        if (!isFlag(word)) {
            const next = left.shift();
            if (!next) throw new CommandError(`"${word}" is one too many. ${usage()}`);
            const [name, def] = next;
            values[name] = def.read(word, known);
            continue;
        }
        const { name, inline } = readFlag(word, flags);
        const def = flags[name] as Argument<unknown>;
        if (def.isSwitch) {
            if (inline !== undefined) throw new CommandError(`--${name} takes no value`);
            values[name] = true;
            continue;
        }
        const given = inline ?? words[++at];
        if (given === undefined)
            throw new CommandError(`--${name} needs a ${labelOf(name, def)}. ${usage()}`);
        const value = def.read(given, known);
        if (def.isMany) (values[name] as unknown[]).push(value);
        else values[name] = value;
    }
    const missing = left.find(([, { isOptional }]) => !isOptional);
    if (missing) throw new CommandError(`The ${labelOf(...missing)} is missing. ${usage()}`);
    return values;
}

/**
 * Runs a line, and resolves with what it answers, as lines. An empty one does nothing. Until its
 * first await, the command runs at once. Throws a `CommandError` for whoever typed it.
 */
export function runLine<Context>(
    line: string,
    commands: readonly Command<Context>[],
    context: Context,
    known: Vocabulary,
): readonly string[] | Promise<readonly string[]> {
    const { words, openQuote } = splitLine(line);
    if (openQuote !== undefined) throw new CommandError(`A quote is never closed: ${openQuote}`);
    const [first, ...rest] = words.map(({ text }) => text);
    if (first === undefined) return [];
    const command = findCommand(first, getAvailable(commands, known));
    const answer = command.run(context, readValues(command, rest, known));
    const toLines = (said: string | readonly string[]) => [said].flat();
    return answer instanceof Promise ? answer.then(toLines) : toLines(answer);
}
