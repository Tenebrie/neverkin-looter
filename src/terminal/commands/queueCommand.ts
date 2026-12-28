import { getRarityFor } from '../../sim/affixes.ts';
import type { ItemRecipe } from '../../sim/lootQueue.ts';
import { oneOf } from '../argumentTypes.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';

function describeRecipe({ kind, affixes = [] }: ItemRecipe): string {
    const names = affixes.map((one) => ('id' in one ? one.id : `any ${one.family}`)).join(', ');
    return `${getRarityFor(affixes.length)} ${kind}${names && `: ${names}`}`;
}

export const queueCommand = defineWorldCommand({
    name: 'queue',
    help: 'Lists the items that are going to drop for you soon, or empties that list',
    details: [
        'They take the place of others, in no order. New characters start with what suits their class.',
    ],
    examples: ['queue', 'queue clear'],
    args: {
        change: optional(oneOf<'clear'>('clear', () => [{ value: 'clear', note: 'empties it' }])),
    },
    run({ player }, { change }) {
        const { lootQueue = [] } = player;
        if (change === 'clear') {
            player.lootQueue = [];
            return `Took out ${lootQueue.length}`;
        }
        return lootQueue.length > 0 ? lootQueue.map(describeRecipe) : 'Nothing is in your queue';
    },
});
