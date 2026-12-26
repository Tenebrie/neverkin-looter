import { number } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

export const unlockCommand = defineWorldCommand({
    name: 'unlock',
    help: 'Sets the highest rift that is open, up or down, and refills every shop to match',
    details: [
        'It is as if the boss of the rift below was the last one you beat.',
        'What you sold is gone from the shelves then, as with `restock`.',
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
        return `The highest open rift is ${interventions.unlockRifts(level)}, and every shop has new goods`;
    },
});
