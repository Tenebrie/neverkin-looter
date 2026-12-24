import { number, oneOf } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';
import type { WorldContext } from '../worldContext.ts';

/** Something about the game itself, for everyone in it. */
interface GameRule {
    help: string;
    usual: number;
    least: number;
    most: number;
    set(context: WorldContext, value: number): void;
}

const RULES = {
    speed: {
        help: 'how many times as fast as usual time passes',
        ...{ usual: 1, least: 0.02, most: 3 },
        set: ({ setSpeed }, value) => setSpeed(value),
    },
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
    examples: ['game speed 0.2', 'game speed'],
    args: {
        rule: oneOf<RuleName>('rule', () => Object.keys(RULES).map((value) => ({ value }))),
        value: optional(number({ label: 'value' })),
    },
    run(context, { rule, value }) {
        const { usual, least, most, set } = RULES[rule];
        const wanted = value ?? usual;
        if (wanted < least || wanted > most)
            throw new CommandError(`The ${rule} goes from ${least} to ${most}`);
        set(context, wanted);
        return wanted === usual
            ? `The ${rule} is as usual`
            : `The ${rule} is ${wanted} instead of ${usual}`;
    },
});
