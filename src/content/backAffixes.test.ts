import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getVesselSize } from '../sim/actorStats.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { RolledAffix } from '../sim/items.ts';
import { createSimulation } from '../sim/simulation.ts';
import { getStats } from '../sim/stats.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

/** Briar with these affixes on her back, and so much sap. */
function setUp(affixes: readonly RolledAffix[], sap = 0) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'sentinel', { x: 0, y: 0 });
    briar.inventory = { bag: [], worn: { back: { id: 1, kind: 'saddlebags', affixes } } };
    if (sap > 0) giveBuff(content, briar, 'sap', briar.id, { stacks: sap });
    const wait = async (seconds: number) => {
        for (let i = 0; i < seconds * 60; i++) await simulation.step(new Map());
    };
    return { briar, wait, sapOf: () => briar.buffs.sap?.stacks ?? 0 };
}

it('makes room for more sap, which spills once the item is off', async () => {
    const { briar, wait, sapOf } = setUp([{ id: 'resinous', value: 20 }]);
    giveBuff(content, briar, 'sap', briar.id, { stacks: 500 });
    expect([sapOf(), getVesselSize(content, briar)]).toEqual([120, 120]);
    briar.inventory = { bag: [], worn: {} };
    await wait(1.2);
    expect([sapOf(), getVesselSize(content, briar)]).toEqual([100, 100]);
});

it('lets sap rise faster, in whole ones', async () => {
    const [plain, faster] = [setUp([]), setUp([{ id: 'ofEarlySpring', value: 5 }])];
    await Promise.all([plain.wait(20.5), faster.wait(20.5)]);
    expect(plain.sapOf()).toBeGreaterThan(17);
    expect(faster.sapOf() / plain.sapOf()).toBeCloseTo(1.5, 1);
});

it('counts the bag as half-full by its cells', () => {
    const { briar } = setUp([{ id: 'ofThePackMule', value: 10 }]);
    const { armor } = getStats(content, briar);
    // Each takes 6 of the bag's 72 cells.
    const carry = (count: number) => {
        const bag = Array.from({ length: count }, (_, i) => ({
            ...{ x: (i % 6) * 2, y: Math.floor(i / 6) * 3, turns: 0 as const },
            item: { id: 10 + i, kind: 'firefightersCoat' },
        }));
        briar.inventory = { bag, worn: briar.inventory!.worn };
        return getStats(content, briar).armor - armor;
    };
    expect([carry(5), carry(6), carry(12), carry(0)]).toEqual([0, 10, 10, 0]);
});
