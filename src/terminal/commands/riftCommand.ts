import { getOfferedRiftLevel, getSpecialDifficulty } from '../../sim/rift.ts';
import { number, oneOf } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';

export const riftCommand = defineWorldCommand({
    name: 'rift',
    help: 'Opens a rift in place of the one that is open, and enters it',
    details: [
        'The level is your own if it is open, if left out. Others can be opened all the same, but their boss opens no more.',
        'Whoever was in the old rift goes home',
        'With --in, it is in that place, also in one that is unfinished. Otherwise it is in any other than the last.',
    ],
    examples: ['rift 3', 'rift --in drownedHarbour', 'rift 5 --difficulty hard'],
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
        difficulty: oneOf('difficulty', ({ content }) =>
            Object.entries(content.rift?.difficulties ?? {}).map(([value, { text }]) => ({
                value,
                note: text,
            })),
        ),
    },
    run(
        { content, world, player, simulation: { interventions } },
        { level, in: place, difficulty },
    ) {
        if (!content.rift) throw new CommandError('This game has no rifts');
        const opened = level ?? getOfferedRiftLevel(content, world, player);
        interventions.openRift(player, opened, place, difficulty);
        const where = place === undefined ? '' : ` in ${place}`;
        const special = getSpecialDifficulty(content.rift, { ...(difficulty && { difficulty }) });
        const how = special === undefined ? '' : ` on ${special}`;
        return `You are in a new rift of level ${opened}${how}${where}`;
    },
});
