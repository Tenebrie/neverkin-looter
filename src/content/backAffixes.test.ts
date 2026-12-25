import { expect, it } from 'vitest';
import { getStats } from '../sim/stats.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

it('counts the bag as half-full by its cells', () => {
    const briar = spawnActor(createWorld(1), content, 'sentinel', { x: 0, y: 0 });
    const back = { id: 1, kind: 'saddlebags', affixes: [{ id: 'ofThePackMule', value: 10 }] };
    briar.inventory = { bag: [], worn: { back } };
    const { armor } = getStats(content, briar);
    // Each takes 6 of the bag's 72 cells.
    const carry = (count: number) => {
        const bag = Array.from({ length: count }, (_, i) => ({
            ...{ x: (i % 6) * 2, y: Math.floor(i / 6) * 3, turns: 0 as const },
            item: { id: 10 + i, kind: 'firefightersCoat' },
        }));
        briar.inventory = { bag, worn: { back } };
        return getStats(content, briar).armor - armor;
    };
    expect([carry(5), carry(6), carry(12), carry(0)]).toEqual([0, 10, 10, 0]);
});
