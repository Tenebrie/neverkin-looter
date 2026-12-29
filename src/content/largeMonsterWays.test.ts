import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { content } from './gameContent.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';

const still = { x: 0, y: 0 };

/** Both places are floor of a room, where monsters stood when it was opened. */
it.each([
    {
        what: 'magic Floor Model',
        kind: 'floorModel',
        buff: 'magic',
        place: 'wetfield',
        seed: 2,
        from: { x: 1074.6, y: 1104.5 },
        to: { x: 1088.7, y: 1094.6 },
    },
    {
        what: 'rare Floor Model',
        kind: 'floorModel',
        buff: 'rare',
        place: 'wetfield',
        seed: 1,
        from: { x: 1174.8, y: 1068.5 },
        to: { x: 1158.3, y: 1073.4 },
    },
    {
        what: 'rare Brute',
        kind: 'brute',
        buff: 'rare',
        place: 'drownedHarbour',
        seed: 5,
        from: { x: 1022.8, y: 1101.1 },
        to: { x: 1016.1, y: 1088.1 },
    },
] satisfies {
    what: string;
    kind: string;
    buff: string;
    place: string;
    seed: number;
    from: Vec2;
    to: Vec2;
}[])(
    'a $what gets to someone in the same room within 40 seconds',
    async ({ kind, buff, place, seed, from, to }) => {
        const attack = async (buffs: Record<string, number>) => {
            const world = createWorld(seed);
            world.auction = 'off';
            const simulation = createSimulation(content, world, strictHost);
            const hero = spawnActor(world, content, 'warden', still);
            simulation.interventions.openRift(hero, 6, { asked: place });
            world.actors = [hero];
            hero.position = { ...to };
            hero.health = 1e7;
            spawnActor(world, content, kind, from, { buffs });
            for (let tick = 0; tick < 40 * 60 && hero.health >= 1e7; tick++)
                await simulation.step(new Map([[hero.id, { move: still, aim: from }]]));
            return hero.health < 1e7;
        };
        expect(await attack({}), 'an ordinary one').toBe(true);
        expect(await attack({ [buff]: 1 }), `a ${buff} one`).toBe(true);
    },
);
