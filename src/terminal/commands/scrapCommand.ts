import { number } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

export const scrapCommand = defineWorldCommand({
    name: 'scrap',
    help: 'Gives you scrap to spend, or takes it if the number is negative',
    examples: ['scrap 1000'],
    args: { amount: number({ least: -1e9, most: 1e9, isWhole: true }) },
    run({ player, simulation: { interventions } }, { amount }) {
        const total = interventions.giveScrap(player, amount);
        if (total === undefined) throw new CommandError('You have nowhere to keep it');
        return `You have ${total} scrap`;
    },
});
