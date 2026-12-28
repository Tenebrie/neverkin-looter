import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

it('puts the shoes and hoof covers of whoever has talons in their bag', () => {
    const world = createWorld();
    const simulation = createSimulation(content, world, strictHost);
    const actor = spawnActor(world, content, 'dancer', { x: 0, y: 0 }, { body: 'avian' });
    const items = [
        { kind: 'softBoots', worn: ['feet'] },
        { kind: 'couriersHoofWraps', worn: ['hindHooves'] },
    ];
    simulation.restore(actor, { experience: 0, items, lootQueue: [] });
    expect(actor.inventory?.worn['feet']?.kind).toBe('talons');
    expect(actor.inventory?.bag.map(({ item }) => item.kind)).toEqual(
        items.map(({ kind }) => kind),
    );
    expect(world.drops).toEqual([]);
});
