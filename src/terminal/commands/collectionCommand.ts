import { listCollected } from '../../sim/collection.ts';
import { oneOf } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand } from '../defineCommand.ts';

/** Everything there is a place for, or one kind of it. */
const wanted = oneOf('all or item', ({ content }) => [
    { value: 'all', note: 'everything there is' },
    ...listCollected(content).map((value) => ({
        value,
        note: content.items?.[value]?.name ?? value,
    })),
]);

export const collectionCommand = defineWorldCommand({
    name: 'collection',
    help: 'Adds items to your collection, or takes them out',
    details: [
        'Adding gives the same rewards as handing one in at level 1. What is taken out can be handed in again.',
    ],
    examples: ['collection unlock all', 'collection lock all', 'collection unlock galaGown'],
    args: {
        change: oneOf<'unlock' | 'lock'>('unlock or lock', () => [
            { value: 'unlock', note: 'adds it' },
            { value: 'lock', note: 'takes it out' },
        ]),
        what: wanted,
    },
    run({ content, player, simulation: { interventions } }, { change, what }) {
        const kinds = what === 'all' ? listCollected(content) : [what];
        const count = interventions.changeCollection(player, change, kinds);
        if (count === undefined) throw new CommandError('You have no collection');
        return `${change === 'unlock' ? 'Added' : 'Took out'} ${count}`;
    },
});
