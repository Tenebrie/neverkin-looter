import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getWorth } from '../sim/experience.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, populateRoom, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { EXPERIENCE_PER_RIFT, levelTable } from './levelTable.ts';

/** How far from it a rift may be. A round number is nicer. */
const TOLERANCE = 0.08;
const RIFTS = 40;

/** The experience in a whole rift of this level, boss included, on average. */
async function measureRift(level: number): Promise<number> {
    const stone = content.room.entities?.find(({ kind }) => kind === 'riftstone');
    if (!stone) throw new Error('No riftstone');
    let sum = 0;
    for (let seed = 0; seed < RIFTS; seed++) {
        const world = createWorld(seed);
        world.completedRiftLevel = level;
        populateRoom(world, content);
        const player = spawnActor(world, content, 'player', {
            x: stone.position.x,
            y: stone.position.y + 2,
        });
        // Opened as in play, so that units are however the game makes them.
        const simulation = createSimulation(content, world, strictHost);
        const still = { x: 0, y: 0 };
        const input = { move: still, aim: still, interact: true, choice: level } as const;
        await simulation.step(new Map([[player.id, input]]));
        if (world.rift?.level !== level) throw new Error('No rift of that level');
        for (const actor of world.actors)
            if (content.actors[actor.kind as 'player'].team !== 'players' && actor.asleep)
                sum += getWorth(content, levelTable, actor, actor.buffs);
    }
    return sum / RIFTS;
}

it.each(levelTable.thresholds.map((_, index) => index + 1))(
    'gives as much experience in a rift of level %i as levels count on',
    async (level) => {
        const found = await measureRift(level);
        const off = Math.abs(found / EXPERIENCE_PER_RIFT - 1);
        expect(
            off,
            `A rift now gives ${Math.round(found)}: change what monsters are worth`,
        ).toBeLessThan(TOLERANCE);
    },
);
