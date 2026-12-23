import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { spreadActors } from '../../sim/movement.ts';
import { createGround } from '../../sim/ground.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content } from '../gameContent.ts';

const still = { x: 0, y: 0 };

/** The boss, and someone who can't be killed, who is wherever `place` says. */
async function meet(seconds: number, place: (time: number) => { x: number; y: number }) {
    const world = createWorld(1);
    const simulation = createSimulation(
        { ...content, room: { width: 80, height: 80 } },
        world,
        strictHost,
    );
    const boss = spawnActor(world, content, 'unhugged', { x: 0, y: 0 });
    const hero = spawnActor(world, content, 'sentinel', place(0));
    const seen: { backwards: boolean; walking: boolean; skill: string | undefined }[] = [];
    for (let tick = 0; tick < seconds * 60; tick++) {
        hero.position = place(tick / 60);
        hero.health = 1e6;
        await simulation.step(new Map([[hero.id, { move: still, aim: still }]]));
        const { x, y } = boss.velocity;
        const walking = Math.hypot(x, y) > 1;
        const along = x * Math.cos(boss.facing) + y * Math.sin(boss.facing);
        seen.push({ walking, backwards: walking && along < 0, skill: boss.action?.skill });
    }
    const share = (test: (one: (typeof seen)[number]) => boolean) =>
        seen.filter(test).length / seen.length;
    return { boss, share };
}

it('walks after whoever circles it, and faces where it goes', async () => {
    const circle = (time: number) => ({ x: Math.cos(time) * 7, y: Math.sin(time) * 7 });
    const { share } = await meet(20, circle);
    expect(share(({ walking }) => walking)).toBeGreaterThan(0.6);
    expect(share(({ backwards }) => backwards)).toBeLessThan(0.05);
    // It wails now and then, not all the time.
    const wailing = share(({ skill }) => skill === 'eruption');
    expect(wailing).toBeGreaterThan(0.2);
    expect(wailing).toBeLessThan(0.7);
});

it('takes turns between its skills with someone who stays close', async () => {
    const { share } = await meet(20, () => ({ x: 2.4, y: 0 }));
    expect(share(({ skill }) => skill === 'slam')).toBeGreaterThan(0.2);
    expect(share(({ skill }) => skill === 'eruption')).toBeGreaterThan(0.1);
});

it('hardly gives way to a crowd of small ones', () => {
    const world = createWorld(1);
    const boss = spawnActor(world, content, 'unhugged', { x: 0, y: 0 });
    const rat = spawnActor(world, content, 'swarmRat', { x: 1, y: 0 });
    const room = { ...content, room: { width: 80, height: 80 } };
    spreadActors(world, content, createGround(room, { rift: null, plainEntities: [] }));
    expect(rat.position.x - 1).toBeGreaterThan(Math.abs(boss.position.x) * 5);
});
