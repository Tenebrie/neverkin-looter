import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getVesselSize } from '../sim/actorStats.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { RolledAffix } from '../sim/items.ts';
import { createSimulation } from '../sim/simulation.ts';
import { getStats } from '../sim/stats.ts';
import { openFor, rollItem } from '../sim/affixes.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { listAdditions } from '../sim/crafting.ts';
import { createRng } from '../sim/rng.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

/** Briar with these affixes on her chest, and so much sap. */
function setUp(affixes: readonly RolledAffix[], sap = 0) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'sentinel', { x: 0, y: 0 });
    briar.inventory = { bag: [], worn: { torso: { id: 1, kind: 'quiltedVest', affixes } } };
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

/** Every affix that comes up on many legendary vests. */
function listRolled(from: typeof content): Set<string> {
    const rolls = Array.from({ length: 300 }, (_, seed) =>
        rollItem(from, 'quiltedVest', 1, 'legendary', createRng(seed)),
    );
    return new Set(rolls.flatMap(({ affixes = [] }) => affixes.map(({ id }) => id)));
}

const bound = Object.entries<AffixDef>(content.affixes).flatMap(([id, { onlyFor }]) =>
    onlyFor === undefined ? [] : [[id, onlyFor] as const],
);

it.each(bound)('rolls and crafts %s only for the class %s', (id, onlyFor) => {
    expect(Object.keys(content.classes)).toContain(onlyFor);
    const vest = { id: 1, kind: 'quiltedVest', level: 1 };
    const canAdd = (from: typeof content) =>
        listAdditions(from, vest).some(({ affixes }) => affixes.some((one) => one.id === id));
    for (const who of [undefined, ...Object.keys(content.classes)]) {
        const from = who === undefined ? content : (openFor(content, who) as typeof content);
        expect(listRolled(from).has(id), who).toBe(who === onlyFor);
        expect(canAdd(from), who).toBe(who === onlyFor);
    }
});

it('does nothing for another class', () => {
    const wear = (kind: string) => {
        const actor = spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
        const affixes = [{ id: 'resinous', value: 20 }];
        actor.inventory = { bag: [], worn: { torso: { id: 1, kind: 'quiltedVest', affixes } } };
        return getStats(content, actor).resourceLimit;
    };
    expect([wear('sentinel'), wear('dancer')]).toEqual([20, 0]);
});
