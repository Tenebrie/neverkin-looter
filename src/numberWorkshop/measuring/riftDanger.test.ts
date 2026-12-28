import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { content as gameContent } from '../../content/gameContent.ts';
import type { Content } from '../../sim/content.ts';
import { createGroundSource } from '../../sim/ground.ts';
import { createRng } from '../../sim/rng.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { createPlainContent } from './plainContent.ts';
import { isWarnedOf } from './riftDanger.ts';
import { createRiftPlayer } from './riftPlayer.ts';

const content = createPlainContent(gameContent, 10);
/** The game with a wind-up that always shows where it goes, whatever becomes of the real one. */
const game: Content = {
    ...content,
    room: { width: 60, height: 60 },
    skills: {
        ...content.skills,
        smash: {
            ...content.skills['smash']!,
            values: { damage: 1 },
            vfx: { windup: 'area' },
        },
    },
};

/** How often someone is hit in 20 s in front of a Brute, by how often they notice what is about to land. */
async function countHits(notices: number): Promise<number> {
    const world = createWorld(3);
    const simulation = createSimulation(game, world, strictHost);
    const me = spawnActor(world, game, 'hexdealer', { x: 0, y: 0 });
    const brute = spawnActor(world, game, 'brute', { x: 4, y: 0 });
    const attention = { notices, noticesSudden: 0, reacts: [0.2, 0.3] as const };
    const player = createRiftPlayer(game, world, me, createRng(1), attention);
    const groundFor = createGroundSource(game);
    let hits = 0;
    for (let tick = 0; tick < 20 * 60; tick++) {
        brute.health = 1e5;
        const events = await simulation.step(new Map([[me.id, player.decide(groundFor(world))]]));
        player.watch(events);
        hits += events.filter(
            ({ type, ...event }) => type === 'hit' && 'target' in event && event.target === me.id,
        ).length;
    }
    return hits;
}

it('gets out of what it is warned of, as often as it notices', async () => {
    const [blind, attentive] = [await countHits(0), await countHits(1)];
    expect(blind).toBeGreaterThan(3);
    expect(attentive).toBeLessThan(blind / 3);
});

it('knows which attacks warn', () => {
    expect(isWarnedOf(gameContent, 'smash')).toBe(true);
    expect(isWarnedOf(gameContent, 'claw')).toBe(false);
    expect(isWarnedOf(gameContent, 'wardFriends')).toBe(false);
});
