import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { content } from './gameContent.ts';
import { giveBuff } from '../sim/buffs.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, spawnActor } from '../sim/world.ts';

it.each([
    ['steadfastArmor', 'steadfast', undefined],
    ['braced', 'bracing', undefined],
    ['capacitor', undefined, 'capacitorVest'],
    ['hotGoods', undefined, 'theFence', 'mainHand'],
])('takes %s away with the item that gave it', async (buff, affix, unique, slot = 'torso') => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'sentinel', { x: 0, y: 0 });
    const kind = unique ?? 'capacitorVest';
    hero.inventory = {
        bag: [],
        worn: { [slot]: { id: 900, kind, ...(affix && { affixes: [{ id: affix, value: 6 }] }) } },
    };
    giveBuff(content, hero, buff, hero.id, { stacks: 6 });
    const input = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } };
    await simulation.step(new Map([[hero.id, { ...input, item: { type: 'unequip', slot } }]]));
    expect(hero.inventory.worn[slot]).toBeUndefined();
    expect(hero.buffs[buff]).toBeUndefined();
});
