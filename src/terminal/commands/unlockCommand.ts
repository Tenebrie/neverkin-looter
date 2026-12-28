import { number } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

export const unlockCommand = defineWorldCommand({
    name: 'unlock',
    help: 'Goes on or back to a rift, and refills every shop to match',
    details: [
        'It is as if the boss of the rift below was the highest one you beat. A few above it are open too',
        'What you sold is gone from the shelves then, as with `restock`',
    ],
    examples: ['unlock 6'],
    args: {
        level: number({
            least: 1,
            most: ({ content }) => content.rift?.levels?.highest ?? 1,
            isWhole: true,
        }),
    },
    run({ content, simulation: { interventions } }, { level }) {
        if (!content.rift) throw new CommandError('This game has no rifts');
        return `Every rift up to ${interventions.unlockRifts(level)} is open, and every shop has new goods`;
    },
});
