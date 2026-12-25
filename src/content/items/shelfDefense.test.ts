import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { Content } from '../../sim/content.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content as game } from '../gameContent.ts';

const still = { x: 0, y: 0 };
/** One plain hit on whoever stands to the east. */
const poke: Content['skills'][string] = {
    ...{ windup: 0, recovery: 0.1, moveFactor: 0 },
    area: { range: 3, arc: 1 },
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, 1);
    },
};
const content: Content = {
    ...game,
    actors: {
        ...game.actors,
        shooter: { ...game.actors.player, body: game.bodies.human, skills: ['poke'] },
        visitor: {
            team: 'monsters',
            radius: 0.5,
            moveSpeed: 0,
            acceleration: 1,
            maxHealth: 1000,
            skills: [],
        },
    },
    skills: { ...game.skills, poke },
};

/** A shooter with a visitor in front of them, and others behind that one. */
function open(others = 0) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const shooter = spawnActor(world, content, 'shooter', still);
    const slot = content.actors.shooter?.body?.slots.find(({ takes }) => takes === 'weapon');
    shooter.inventory = {
        bag: [],
        worn: { [slot?.name ?? '']: { id: 900, kind: 'shelfDefense' } },
    };
    const add = (x: number) => spawnActor(world, content, 'visitor', { x, y: 0 });
    const visitor = add(2);
    const behind = Array.from({ length: others }, (_, index) => add(4.5 + index));
    const hit = async () => {
        const input = { move: still, aim: { x: 9, y: 0 } };
        await simulation.step(new Map([[shooter.id, { ...input, skill: 0 as const }]]));
        for (let tick = 0; tick < 12; tick++) await simulation.step(new Map([[shooter.id, input]]));
    };
    const nailsIn = ({ buffs }: typeof visitor) => buffs.nailed?.stacks ?? 0;
    return { shooter, visitor, behind, hit, nailsIn };
}

it('nails an enemy to the floor with the fifth hit, and starts over', async () => {
    const { visitor, hit, nailsIn } = open();
    for (let i = 1; i <= 4; i++) {
        await hit();
        expect(nailsIn(visitor)).toBe(i);
    }
    expect(visitor.buffs.immobilized).toBeUndefined();
    await hit();
    expect(visitor.buffs.immobilized).toBeDefined();
    expect(nailsIn(visitor)).toBe(0);
});

it('has the nails of the dead fly into the others around them', async () => {
    const { shooter, visitor, behind, hit, nailsIn } = open(2);
    giveBuff(content, visitor, 'nailed', shooter.id, { stacks: 3 });
    visitor.health = 0.1;
    await hit();
    expect(visitor.health).toBe(0);
    // Three, or four with the one that killed.
    const landed = behind.map(nailsIn);
    expect(landed.reduce((sum, nails) => sum + nails, 0)).toBeGreaterThanOrEqual(3);
    expect(Math.min(...landed)).toBeGreaterThanOrEqual(1);
});
