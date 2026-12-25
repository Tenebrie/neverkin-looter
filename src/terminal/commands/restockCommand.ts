import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

export const restockCommand = defineWorldCommand({
    name: 'restock',
    help: 'Refills every shop, as when a boss dies',
    details: [
        'What you sold is gone from the shelves then. Shopkeepers keep what they wear of it.',
        'The level is that of the highest rift that is open to you.',
    ],
    examples: ['restock'],
    run({ content, simulation: { interventions } }) {
        if (!content.trade) throw new CommandError('There are no shops here');
        interventions.restockShops();
        return 'Every shop has new goods';
    },
});
