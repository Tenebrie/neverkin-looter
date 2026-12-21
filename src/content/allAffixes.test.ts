import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { describeAffix } from '../client/statText.ts';
import { getAffixDef, getRarity, RARITIES, rollItem } from '../sim/affixes.ts';
import { getItemDef } from '../sim/items.ts';
import { createRng } from '../sim/rng.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, populateRoom, spawnActor } from '../sim/world.ts';
import { affixes } from './allAffixes.ts';
import { outfits } from './allOutfits.ts';
import type { Wearable } from './defineItem.ts';
import { content } from './gameContent.ts';

const WEARABLES: readonly Wearable[] = [
    'head',
    'torso',
    'waist',
    'legs',
    'hands',
    'feet',
    'hooves',
    'back',
    'weapon',
];

it('rolls only on what can be worn, from the first level, with a word that says what it is', () => {
    for (const [id, def] of Object.entries(affixes)) {
        expect(
            def.rollsOn.every((slot) => WEARABLES.includes(slot as Wearable)),
            id,
        ).toBe(true);
        expect(def.tiers[0]?.level, id).toBe(1);
        expect(def.name.startsWith('of ')).toBe(def.kind === 'suffix');
    }
});

it('reaches three prefix families and three suffix families on everything that can be worn', () => {
    for (const slot of WEARABLES) {
        const families = (kind: 'prefix' | 'suffix') =>
            new Set(
                Object.values(affixes)
                    .filter((def) => def.kind === kind && def.rollsOn.includes(slot))
                    .map(({ family }) => family),
            ).size;
        // As many as a legendary has of each.
        expect(families('prefix'), slot).toBeGreaterThanOrEqual(RARITIES.legendary.ofEach);
        expect(families('suffix'), slot).toBeGreaterThanOrEqual(RARITIES.legendary.ofEach);
    }
});

it('rolls every piece as legendary, gives feet and hooves movement first, and says what every affix does', () => {
    const pieces = Object.values(outfits).flatMap(({ kinds }) => kinds);
    for (const [index, kind] of pieces.entries()) {
        const rolled = rollItem(content, kind, 10, 'legendary', createRng(index));
        const item = { id: index, ...rolled };
        expect(getRarity(item), kind).toBe('legendary');
        const wornOn = [getItemDef(content, kind).wornOn].flat();
        const [prefix] = (rolled.affixes ?? []).filter(
            ({ id }) => getAffixDef(content, id).kind === 'prefix',
        );
        if (wornOn.includes('feet') || wornOn.includes('hooves'))
            expect(prefix && getAffixDef(content, prefix.id).family).toBe('movement');
        for (const affix of rolled.affixes ?? [])
            expect(describeAffix(content, item, affix).length, affix.id).toBeGreaterThan(0);
    }
});

it('rolls what the wardrobe gives, as magic, rare and legendary in turn', async () => {
    const world = createWorld(3);
    populateRoom(world, content);
    const simulation = createSimulation(content, world, strictHost);
    const wardrobe = world.plainEntities.find(({ kind }) => kind === 'outfitWardrobe');
    if (!wardrobe) throw new Error('No wardrobe');
    const { x, y } = wardrobe.position;
    const player = spawnActor(world, content, 'hexdealer', { x, y: y + 1.5 });
    const input = { move: { x: 0, y: 0 }, aim: { x, y }, interact: true };
    await simulation.step(new Map([[player.id, input]]));
    const rarities = world.drops.map(({ item }) => getRarity(item));
    expect(rarities.slice(0, 3)).toEqual(['magic', 'rare', 'legendary']);
    expect(world.drops.every(({ item }) => item.level === 10)).toBe(true);
});
