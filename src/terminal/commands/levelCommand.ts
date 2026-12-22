import { getExperienceAt, getHighestLevel, getLevel } from '../../sim/levels.ts';
import { number } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

export const levelCommand = defineWorldCommand({
    name: 'level',
    help: 'Sets your level, up or down',
    examples: ['level 3'],
    args: {
        level: number({
            least: 1,
            most: ({ content: { levels } }) => (levels ? getHighestLevel(levels) : 1),
            isWhole: true,
        }),
    },
    run({ content, player, simulation: { interventions } }, { level }) {
        if (!content.levels) throw new CommandError('This game has no levels');
        const wanted = getExperienceAt(content.levels, level);
        interventions.giveExperience(player, wanted - (player.experience ?? 0));
        return `You are level ${getLevel(content, player)}`;
    },
});
