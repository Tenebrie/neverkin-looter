import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, populateRoom, spawnActor } from '../../sim/world.ts';
import { content } from '../gameContent.ts';

async function openChest(kind: string) {
    const world = createWorld(1);
    populateRoom(world, content);
    const simulation = createSimulation(content, world, strictHost);
    const chest = world.plainEntities.find((entity) => entity.kind === 'fancyChest');
    if (!chest) throw new Error('No chest in the town');
    const player = spawnActor(world, content, kind, {
        x: chest.position.x,
        y: chest.position.y + 1.5,
    });
    const still = { ...player.position };
    const open = () =>
        simulation.step(
            new Map([[player.id, { move: { x: 0, y: 0 }, aim: still, interact: true }]]),
        );
    await open();
    return { world, player, open };
}

const kindsOf = (world: { drops: readonly { item: { kind: string } }[] }) =>
    world.drops.map(({ item }) => item.kind).sort();

it('gives one of everything that fits whoever opens it, and a spear', async () => {
    const { world } = await openChest('briar');
    expect(kindsOf(world)).toEqual(
        [
            'pointedHat',
            'quiltedVest',
            'ropeBelt',
            'paringKnife',
            'hatchet',
            'workGloves',
            'saddlebags',
            'softBoots',
            'softBoots',
            'ashSpear',
        ].sort(),
    );
    const witch = await openChest('hexdealer');
    expect(kindsOf(witch.world)).toContain('patchworkSkirt');
    expect(kindsOf(witch.world)).not.toContain('saddlebags');
});

it('waits until what it gave has been taken', async () => {
    const { world, player, open } = await openChest('hexdealer');
    const count = world.drops.length;
    await open();
    expect(world.drops).toHaveLength(count);
    world.drops = world.drops.filter(({ owner }) => owner !== player.id);
    await open();
    expect(world.drops).toHaveLength(count);
});
