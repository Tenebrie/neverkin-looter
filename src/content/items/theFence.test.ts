import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { giveBuff } from '../../sim/buffs.ts';
import type { ActorDef, Content } from '../../sim/api.ts';
import type { SimEvent } from '../../sim/events.ts';
import { createSimulation } from '../../sim/simulation.ts';
import type { ActorInput } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content as game } from '../gameContent.ts';

const still = { x: 0, y: 0 };
const skill = { windup: 0, recovery: 0.1, moveFactor: 0, area: { range: 3, arc: 1 } };
const visitor: ActorDef = {
    ...{ team: 'monsters', radius: 0.5, moveSpeed: 0, acceleration: 1 },
    ...{ maxHealth: 10_000, skills: [] },
};
const content: Content = {
    ...game,
    actors: {
        ...game.actors,
        smith: { ...game.actors.player, body: game.bodies.human, skills: ['sweep', 'flurry'] },
        visitor,
        heavyVisitor: { ...visitor, heavy: true },
    },
    skills: {
        ...game.skills,
        sweep: {
            ...skill,
            execute(ctx) {
                for (const target of ctx.targets()) void ctx.damage(target, 10);
            },
        },
        // Hits everyone twice in one use.
        flurry: {
            ...skill,
            async execute(ctx) {
                for (let hit = 0; hit < 2; hit++) {
                    for (const target of ctx.targets()) void ctx.damage(target, 10);
                    await ctx.wait(0.05);
                }
            },
        },
    },
};

/** Someone with the weapon in hand, who has sold this many things to it. */
function start(sold = 0) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const smith = spawnActor(world, content, 'smith', still);
    const fence = { id: 900, kind: 'theFence' };
    smith.inventory = { bag: [], worn: { mainHand: fence, offHand: fence } };
    if (sold > 0) giveBuff(content, smith, 'hotGoods', smith.id, { stacks: sold });
    const add = (x: number, y = 0, kind = 'visitor') => spawnActor(world, content, kind, { x, y });
    const events: SimEvent[] = [];
    const act = async (ticks: number, more: Partial<ActorInput> = {}) => {
        const input = { move: still, aim: { x: 9, y: 0 }, ...more };
        for (let tick = 0; tick < ticks; tick++)
            events.push(...(await simulation.step(new Map([[smith.id, input]]))));
    };
    const use = async (slot: 0 | 1) => {
        await act(1, { skill: slot });
        await act(30);
    };
    const countRains = () =>
        events.filter((event) => event.type === 'explosion' && event.vfx === 'scrapRain').length;
    const stacks = () => smith.buffs.hotGoods?.stacks ?? 0;
    return { add, use, events, countRains, stacks };
}

it('pulls those near whoever is hit a little closer, and the heavy half as far', async () => {
    const { add, use } = start();
    const hit = add(2);
    const [near, heavy, far] = [add(2, 3), add(2, -3, 'heavyVisitor'), add(2, 6)];
    await use(0);
    expect(hit.position).toEqual({ x: 2, y: 0 });
    expect(near.position.y).toBeCloseTo(2.4, 5);
    expect(heavy.position.y).toBeCloseTo(-2.7, 5);
    expect(far.position.y).toBe(6);
});

it('pulls nobody into whoever is hit', async () => {
    const { add, use } = start();
    const hit = add(2);
    const near = add(2, 2.2);
    for (let i = 0; i < 4; i++) await use(0);
    expect(near.position.y).toBeLessThan(1.5);
    const [x, y] = [near.position.x - hit.position.x, near.position.y - hit.position.y];
    expect(Math.hypot(x, y)).toBeGreaterThan(0.99);
});

it('uses up one stack for each swing that hits, not for each enemy or hit', async () => {
    const { add, use, stacks, countRains } = start(3);
    await use(0);
    expect(stacks()).toBe(3);
    add(2, 0.5);
    add(2, -0.5);
    await use(0);
    expect(stacks()).toBe(2);
    await use(1);
    expect(stacks()).toBe(1);
    expect(countRains()).toBe(2);
    await use(0);
    await use(0);
    expect(stacks()).toBe(0);
    // None for the swing that had nothing left.
    expect(countRains()).toBe(3);
});

it('makes every hit of that swing stronger, also those after the last stack is gone', async () => {
    const run = async (sold: number) => {
        const { add, use, events } = start(sold);
        add(2);
        await use(1);
        await use(1);
        return events.flatMap((event) => (event.type === 'hit' ? [event.amount] : []));
    };
    // The same seed, so the same rolls.
    const [plain, paid] = [await run(0), await run(1)];
    expect(plain).toHaveLength(4);
    const ratios = paid.map((amount, index) => amount / (plain[index] ?? 0));
    [1.5, 1.5, 1, 1].forEach((ratio, index) => expect(ratios[index]).toBeCloseTo(ratio, 1));
});
