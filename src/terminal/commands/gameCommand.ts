import { number, oneOf } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';
import type { Handling } from '../../sim/world.ts';
import type { WorldContext } from '../worldContext.ts';

/** Something about the game itself, for everyone in it. */
interface GameRule {
    help: string;
    /** Undefined if everyone has their own. */
    usual: number | undefined;
    least: number;
    most: number;
    /** Without a value, as usual. */
    set: (context: WorldContext, value: number | undefined) => void;
}

const handle = (part: keyof Handling, help: string): GameRule => ({
    help: `${help}, in units per second squared, where a run is 7 units per second`,
    ...{ usual: undefined, least: 5, most: 500 },
    set({ world }, value) {
        const { acceleration, braking }: { [part in keyof Handling]: number | undefined } = {
            ...world.handling,
            [part]: value,
        };
        world.handling = {
            ...(acceleration !== undefined && { acceleration }),
            ...(braking !== undefined && { braking }),
        };
    },
});

const RULES = {
    speed: {
        help: 'how many times as fast as usual time passes',
        ...{ usual: 1, least: 0.02, most: 3 },
        set: ({ setSpeed }, value = 1) => setSpeed(value),
    },
    acceleration: handle('acceleration', 'how quickly players get going'),
    braking: handle('braking', 'how quickly players stop and turn'),
} satisfies Record<string, GameRule>;

type RuleName = keyof typeof RULES;

export const gameCommand = defineWorldCommand({
    name: 'game',
    help: 'Changes how the game itself works, for everyone',
    details: [
        ...Object.entries(RULES).map(
            ([name, { help, least, most }]) => `${name}: ${help}, from ${least} to ${most}.`,
        ),
        'Without a number, it is as usual again.',
    ],
    examples: ['game speed 0.2', 'game acceleration 30', 'game acceleration'],
    args: {
        rule: oneOf<RuleName>('rule', () => Object.keys(RULES).map((value) => ({ value }))),
        value: optional(number({ label: 'value' })),
    },
    run(context, { rule, value }) {
        const { usual, least, most, set }: GameRule = RULES[rule];
        if (value !== undefined && (value < least || value > most))
            throw new CommandError(`The ${rule} goes from ${least} to ${most}`);
        set(context, value);
        if (value === undefined || value === usual) return `The ${rule} is as usual`;
        return `The ${rule} is ${value}${usual === undefined ? '' : ` instead of ${usual}`}`;
    },
});
