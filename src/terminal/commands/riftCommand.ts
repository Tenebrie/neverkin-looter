import { getOpenRiftLevel } from '../../sim/rift.ts';
import { number, oneOf } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';

export const riftCommand = defineWorldCommand({
    name: 'rift',
    help: 'Opens a rift in place of the one that is open, and enters it',
    details: [
        'The level is the highest that is open, if left out. Others can be opened all the same.',
        'Whoever was in the old rift goes home.',
        'With --in, it is in that place, also in one that is unfinished. Otherwise it is in any other than the last.',
    ],
    examples: ['rift 3', 'rift --in drownedHarbour'],
    args: {
        level: optional(
            number({
                least: 1,
                most: ({ content }) => content.rift?.levels?.highest ?? 1,
                isWhole: true,
            }),
        ),
    },
    flags: {
        in: oneOf('place', ({ content }) =>
            Object.keys(content.tilesets ?? {}).map((value) => ({ value })),
        ),
    },
    run({ content, world, player, simulation: { interventions } }, { level, in: place }) {
        if (!content.rift) throw new CommandError('This game has no rifts');
        const opened = level ?? getOpenRiftLevel(content, world);
        interventions.openRift(player, opened, place);
        const where = place === undefined ? '' : ` in ${place}`;
        return `You are in a new rift of level ${opened}${where}`;
    },
});
