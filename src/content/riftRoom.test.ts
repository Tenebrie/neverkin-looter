import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getRadius } from '../sim/actorStats.ts';
import { isInside, isOpen } from '../sim/dungeon.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, populateRoom, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

const RIFTS = 40;
/** What a monster may touch a wall by, as rounding goes. */
const SLACK = 0.02;

it('leaves room for every monster of an open rift, however large', async () => {
    const stone = content.room.entities?.find(({ kind }) => kind === 'riftstone');
    if (!stone) throw new Error('No riftstone');
    const stuck: string[] = [];
    for (let seed = 0; seed < RIFTS; seed++) {
        const world = createWorld(seed);
        world.openRiftLevel = 1 + (seed % 3);
        populateRoom(world, content);
        const { x, y } = stone.position;
        const player = spawnActor(world, content, 'player', { x, y: y + 2 });
        const still = { x: 0, y: 0 };
        const input = { move: still, aim: still, interact: true as const };
        await createSimulation(content, world, strictHost).step(new Map([[player.id, input]]));
        const dungeon = world.rift?.dungeon;
        if (!dungeon) throw new Error('No rift');
        for (const actor of world.actors) {
            const { kind, position } = actor;
            if (!isInside(dungeon, position)) continue;
            const reach = getRadius(content, actor) - SLACK;
            const around = [0, 1, 2, 3].map((turn) => ({
                x: position.x + Math.cos((turn * Math.PI) / 2) * reach,
                y: position.y + Math.sin((turn * Math.PI) / 2) * reach,
            }));
            // Next to a pillar is fine: its square isn't open, but there is room beside it.
            const isWall = (spot: typeof position) => {
                const row = dungeon.rows[Math.floor((spot.y - dungeon.origin.y) / dungeon.cell)];
                return row?.[Math.floor((spot.x - dungeon.origin.x) / dungeon.cell)] !== 'o';
            };
            if (around.some((spot) => !isOpen(dungeon, spot) && isWall(spot)))
                stuck.push(`${kind} in rift ${seed}`);
        }
    }
    expect(stuck).toEqual([]);
});
