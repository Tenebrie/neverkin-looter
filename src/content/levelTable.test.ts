import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getWorth } from '../sim/experience.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, populateRoom, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { levelTable } from './levelTable.ts';

/** The part of a rift of their own level that a player clears to gain each level. The first is quick. */
const CLEARED = [0.3, 0.8];
/** How far from that the table may be. Rounder numbers are nicer. */
const TOLERANCE = 0.06;
const RIFTS = 40;

/** The experience in a whole rift of this level, boss included, on average. */
async function measureRift(level: number): Promise<number> {
    const stone = content.room.entities?.find(({ kind }) => kind === 'riftstone');
    if (!stone) throw new Error('No riftstone');
    let sum = 0;
    for (let seed = 0; seed < RIFTS; seed++) {
        const world = createWorld(seed);
        world.openRiftLevel = level;
        populateRoom(world, content);
        const player = spawnActor(world, content, 'player', {
            x: stone.position.x,
            y: stone.position.y + 2,
        });
        // Opened as in play, so that units are however the game makes them.
        const simulation = createSimulation(content, world, strictHost);
        const still = { x: 0, y: 0 };
        await simulation.step(new Map([[player.id, { move: still, aim: still, interact: true }]]));
        if (world.rift?.level !== level) throw new Error('No rift of that level');
        for (const actor of world.actors)
            if (content.actors[actor.kind as 'player'].team !== 'players' && actor.asleep)
                sum += getWorth(content, levelTable, actor, actor.buffs);
    }
    return sum / RIFTS;
}

it('takes a player up a level for the part of a rift that it should', async () => {
    const needed: number[] = [];
    for (const [index] of levelTable.thresholds.entries())
        needed.push((await measureRift(index + 1)) * (CLEARED[index] ?? 1));
    const totals = needed.map((_, index) =>
        Math.round(needed.slice(0, index + 1).reduce((sum, value) => sum + value, 0)),
    );
    const advice = `Rifts have changed: set levelTable.thresholds to about [${totals.join(', ')}]`;
    levelTable.thresholds.forEach((total, index) => {
        const step = total - (levelTable.thresholds[index - 1] ?? 0);
        const off = Math.abs(step / (needed[index] ?? 0) - 1);
        expect(off, advice).toBeLessThan(TOLERANCE);
    });
});
