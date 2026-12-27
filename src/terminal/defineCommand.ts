import type { Content } from '../sim/content.ts';
import type { Branch } from './branches.ts';
import type { Suggestion } from './matching.ts';
import type { GameContext, WorldContext } from './worldContext.ts';

/** What names are looked up in. Client and server know the same names, but only the client has texts. */
export interface Vocabulary {
    content: Content;
    /** What `play` can switch to. Missing where it can't. */
    builds?: readonly Branch[] | undefined;
    /** What `load` can go back to. */
    saves?: readonly string[] | undefined;
    /** What each affix does, in the words of its tooltip. Only for suggestions, so the server has none. */
    affixTexts?: Readonly<Record<string, string>>;
}

/** A kind of value that a command takes, and how it is typed. See `argumentTypes.ts`. */
export interface Argument<Value> {
    /** What it is, for usage and errors, such as `level`. The argument's own name if missing. */
    label?: string;
    /** Turns a word into its value. Throws a `CommandError` that says what is possible. */
    read(word: string, known: Vocabulary): Value;
    /** What can be typed here, after the words before it. */
    suggest?(known: Vocabulary, before: readonly string[]): readonly Suggestion[];
    /** What it accepts, for when there is nothing to suggest, such as `1 to 3`. */
    describe?(known: Vocabulary): string;
    isOptional?: boolean;
    /** Can be given several times. */
    isMany?: boolean;
    /** A flag that takes no value. */
    isSwitch?: boolean;
}

/** One that can be left out, if it is not a flag, which always can be. */
export const optional = <Value>(argument: Argument<Value>): Argument<Value | undefined> => ({
    ...argument,
    isOptional: true,
});

/** A flag that can be given several times. */
export const many = <Value>(argument: Argument<Value>): Argument<readonly Value[]> => ({
    ...(argument as unknown as Argument<readonly Value[]>),
    isMany: true,
});

export type Arguments = Readonly<Record<string, Argument<unknown>>>;

type ValuesOf<Args extends Arguments> = {
    readonly [Name in keyof Args]: Args[Name] extends Argument<infer Value> ? Value : never;
};
type FlagsOf<Flags extends Arguments> = {
    readonly [Name in keyof Flags]: Flags[Name] extends Argument<infer Value>
        ? Value extends readonly unknown[]
            ? Value
            : Value | undefined
        : never;
};

/** What a command says once it is done: a line, or several. */
export type Answer = string | readonly string[];

interface Definition<Context, Args extends Arguments, Flags extends Arguments> {
    /** One word, which is what is typed. */
    name: string;
    /** One line about what it does, for the list of commands. */
    help: string;
    /** More about it, for `help <command>`. */
    details?: readonly string[];
    examples?: readonly string[];
    /** By position, in this order. Optional ones come last. */
    args?: Args;
    /** By name, as in `--count 3`, anywhere after the command. */
    flags?: Flags;
    /** Whether it can be used here. It always can, if missing. */
    isAvailable?(known: Vocabulary): boolean;
    run(context: Context, values: ValuesOf<Args> & FlagsOf<Flags>): Answer | Promise<Answer>;
}

/** A command, whatever it takes. */
export type Command<Context> = Omit<
    Definition<Context, Arguments, Arguments>,
    'run' | 'args' | 'flags'
> & {
    args: Arguments;
    flags: Arguments;
    run(context: Context, values: Readonly<Record<string, unknown>>): Answer | Promise<Answer>;
};

/** Defines commands that run in a context of their own, such as on the client. */
export const createDefiner =
    <Context>() =>
    <
        const Args extends Arguments = Record<never, never>,
        const Flags extends Arguments = Record<never, never>,
    >(
        def: Definition<Context, Args, Flags>,
    ): Command<Context> => ({ args: {}, flags: {}, ...def });

/** Defines a command about the world, which the server runs between two ticks. */
export const defineWorldCommand = createDefiner<WorldContext>();

/** Defines a command about the game as a whole, which also works while choosing a character. */
export const defineGameCommand = createDefiner<GameContext>();
