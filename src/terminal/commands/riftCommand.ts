import { getOpenRiftLevel } from '../../sim/rift.ts';
import { number } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';

export const riftCommand = defineWorldCommand({
    name: 'rift',
    help: 'Opens a rift in place of the one that is open, and enters it',
    details: [
        'The level is the highest that is open, if left out. Others can be opened all the same.',
        'Whoever was in the old rift goes home.',
    ],
    examples: ['rift 3'],
    args: {
        level: optional(
            number({
                least: 1,
                most: ({ content }) => content.rift?.levels?.highest ?? 1,
                isWhole: true,
            }),
        ),
    },
    run({ content, world, player, simulation: { interventions } }, { level }) {
        if (!content.rift) throw new CommandError('This game has no rifts');
        const opened = level ?? getOpenRiftLevel(content, world);
        interventions.openRift(player, opened);
        return `You are in a new rift of level ${opened}`;
    },
});
