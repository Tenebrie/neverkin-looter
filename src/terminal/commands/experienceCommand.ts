import { getLevel } from '../../sim/levels.ts';
import { number } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

export const experienceCommand = defineWorldCommand({
    name: 'xp',
    help: 'Gives you experience, or takes it if the number is negative',
    examples: ['xp 100'],
    args: { amount: number() },
    run({ content, player, simulation: { interventions } }, { amount }) {
        if (!content.levels) throw new CommandError('This game has no levels');
        interventions.giveExperience(player, amount);
        const total = Math.floor(player.experience ?? 0);
        return `You have ${total} experience, which is level ${getLevel(content, player)}`;
    },
});
