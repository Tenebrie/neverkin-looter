import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getWornItems } from '../sim/inventory.ts';
import { getItemDef } from '../sim/items.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, populateRoom, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

it.each(Object.keys(content.classes))(
    'lets a new %s kill a runt with what they start with',
    async (kind) => {
        const world = createWorld(1);
        populateRoom(world, content);
        const simulation = createSimulation(content, world, strictHost);
        const player = spawnActor(world, content, kind, { x: 0, y: 0 });
        const runt = spawnActor(world, content, 'runt', { x: 3, y: 0 });
        let ticks = 0;
        for (; ticks < 400 && runt.health > 0; ticks++) {
            const aim = { ...runt.position };
            await simulation.step(new Map([[player.id, { move: { x: 0, y: 0 }, aim, skill: 0 }]]));
        }
        expect(ticks).toBeLessThan(300);
        expect(player.health).toBeGreaterThan(0);
    },
);

it.each(Object.keys(content.classes))(
    'gives a new %s both hands full of what takes two',
    (kind) => {
        const { inventory } = spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
        if (!inventory) throw new Error('No inventory');
        for (const item of getWornItems(inventory)) {
            const filled = Object.values(inventory.worn).filter(({ id }) => id === item.id);
            expect(filled).toHaveLength(getItemDef(content, item.kind).fills ?? 1);
        }
    },
);
