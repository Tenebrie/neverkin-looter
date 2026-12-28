import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { spawnEntity } from '../sim/entities.ts';
import type { Content } from '../sim/content.ts';
import { createSimulation } from '../sim/simulation.ts';
import { TICK_RATE } from '../sim/config.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { skills } from './allSkills.ts';

const ENTRANCE = { x: 1034, y: 1030 };

/** The game, where this skill is everyone's dodge. */
const withDodge = (skill: string): Content => {
    const { bodies, classes } = content;
    const withIt = <T extends object>(defs: Readonly<Record<string, T>>) =>
        Object.fromEntries(
            Object.entries(defs).map(([name, def]) => [name, { ...def, dodge: skill }]),
        );
    return { ...content, bodies: withIt(bodies), classes: withIt(classes) };
};

/** Uses a skill once towards a portal this far away, and says where that ends. */
async function useTowardsPortal(skill: string, distance: number) {
    const world = createWorld(1);
    const simulation = createSimulation(withDodge(skill), world, strictHost);
    const row = `#${'.'.repeat(9)}##${'.'.repeat(9)}#`;
    const rows = ['#'.repeat(21), ...Array.from({ length: 19 }, () => row), '#'.repeat(21)];
    const dungeon = { origin: { x: 1000, y: 1000 }, cell: 2, rows, entrance: ENTRANCE };
    const portal = spawnEntity(world, { kind: 'portal', position: { x: 0, y: 0 } }).id;
    world.rift = { dungeon, props: [], openedAt: 0, portal };
    const user = spawnActor(world, content, 'warden', { x: -distance, y: 0 });
    const aim = { x: 2000, y: 0 };
    let hasUsed = false;
    for (let tick = 0; tick < 1.5 * TICK_RATE; tick++) {
        const input =
            tick === 0
                ? { move: { x: 1, y: 0 }, aim, skill: 'dodge' as const }
                : { move: { x: 0, y: 0 }, aim };
        await simulation.step(new Map([[user.id, input]]));
        hasUsed ||= user.action?.skill === skill;
    }
    return { hasUsed, ...user.position };
}

// Those that go on for as long as a key is held are in `stampedePortal.test.ts`.
const carriers = Object.entries(skills).flatMap(([name, { category, carries, ...rest }]) =>
    category === 'movement' && carries && !('channel' in rest) ? [name] : [],
);

it.each(carriers)('%s that meets a portal on the way ends where that leads', async (skill) => {
    const ends = [];
    for (let distance = 2; distance < 10; distance += 0.5)
        ends.push(await useTowardsPortal(skill, distance));
    expect(ends.some(({ hasUsed }) => hasUsed)).toBe(true);
    // Those that stop short of the portal never go in.
    const arrived = ends.filter(({ x }) => x > 0);
    expect(arrived.length).toBeGreaterThan(0);
    for (const { x, y } of arrived)
        expect(Math.hypot(x - ENTRANCE.x, y - ENTRANCE.y)).toBeLessThan(1);
});
