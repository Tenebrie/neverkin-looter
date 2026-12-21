import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, populateRoom, spawnActor } from '../../sim/world.ts';
import { fitsSlot, getItemDef } from '../../sim/items.ts';
import { briar } from '../actors/briar.ts';
import { items } from '../allItems.ts';
import { content } from '../gameContent.ts';

async function openChest(kind: string, chestKind = 'fancyChest') {
    const world = createWorld(1);
    populateRoom(world, content);
    const simulation = createSimulation(content, world, strictHost);
    const chest = world.plainEntities.find((entity) => entity.kind === chestKind);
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

const fitsHooves = (kind: string) => fitsSlot(getItemDef(content, kind), { takes: 'hooves' });

it('gives one of everything that fits whoever opens it, and enough for every slot', async () => {
    const { world } = await openChest('briar');
    const given = kindsOf(world);
    const curios = kindsOf((await openChest('briar', 'curioCabinet')).world);
    const outfits = kindsOf((await openChest('briar', 'outfitWardrobe')).world);
    const fits = (kind: string) =>
        (briar.body?.slots ?? []).some((slot) => fitsSlot(getItemDef(content, kind), slot));
    // Between the three chests, everything there is.
    expect([...new Set([...given, ...curios, ...outfits])].sort()).toEqual(
        Object.keys(items).filter(fits).sort(),
    );
    expect(curios.every((kind) => getItemDef(content, kind).effect)).toBe(true);
    // A pair of boots for each pair of hooves.
    expect(given.filter(fitsHooves)).toEqual(['softBoots', 'softBoots']);
    const witch = await openChest('hexdealer');
    expect(kindsOf(witch.world)).toContain('patchworkSkirt');
    expect(kindsOf(witch.world)).not.toContain('saddlebags');
});

it('gives every outfit in pieces for the body of whoever opens it', async () => {
    const briars = kindsOf((await openChest('briar', 'outfitWardrobe')).world);
    const witchs = kindsOf((await openChest('hexdealer', 'outfitWardrobe')).world);
    expect(briars).toContain('bartendersHoofCovers');
    expect(briars).not.toContain('bartendersWorkShoes');
    expect(briars).not.toContain('bartendersSlacks');
    expect(witchs).toContain('bartendersWorkShoes');
    expect(witchs).toContain('bartendersSlacks');
    expect(witchs).not.toContain('bartendersHoofCovers');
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
