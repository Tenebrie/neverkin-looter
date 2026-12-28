import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { ActorDef, Content } from '../../sim/api.ts';
import type { SlotDef } from '../../sim/items.ts';
import { createSimulation } from '../../sim/simulation.ts';
import type { ActorInput } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { overlock, overlocked } from './overlock.ts';

const hand = (name: string): SlotDef => ({
    ...{ name, label: name, takes: 'weapon', at: { x: 0, y: 0 }, size: { width: 1, height: 3 } },
});
const dummy: ActorDef = {
    ...{ team: 'monsters', radius: 0.5, moveSpeed: 0, acceleration: 0 },
    ...{ maxHealth: 1e6, skills: [] },
};
const skill = { windup: 0, recovery: 1 / 60, moveFactor: 0, area: { range: 3, arc: Math.PI * 2 } };
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 100 },
            skills: ['slash', 'flurry', 'miss'],
            body: { slots: [hand('main'), hand('off')], size: { width: 4, height: 4 } },
        },
        dummy,
    },
    skills: {
        slash: {
            ...skill,
            execute(ctx) {
                for (const target of ctx.targets()) void ctx.damage(target, 1);
            },
        },
        // Hits everyone three times in one use.
        flurry: {
            ...skill,
            async execute(ctx) {
                for (let hit = 0; hit < 3; hit++) {
                    for (const target of ctx.targets()) void ctx.damage(target, 1);
                    await ctx.wait(0.05);
                }
            },
        },
        miss: { ...skill, execute() {} },
    },
    buffs: { overlocked },
    // Its own effect with numbers that stay as they are, for a hero of any level.
    items: { overlock: { ...overlock, dropLevels: { from: 1 } } },
};

function start({ dummies = 1, isOffHandFull = false } = {}) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.inventory = {
        bag: [{ item: { id: 91, kind: 'overlock' }, x: 0, y: 0, turns: 0 }],
        worn: {
            main: { id: 90, kind: 'overlock' },
            ...(isOffHandFull && { off: { id: 92, kind: 'overlock' } }),
        },
    };
    for (let index = 0; index < dummies; index++)
        spawnActor(world, content, 'dummy', { x: 1.2, y: index - dummies / 2 });
    const act = async (ticks: number, more: Partial<ActorInput> = {}) => {
        const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 }, ...more };
        for (let tick = 0; tick < ticks; tick++) await simulation.step(new Map([[hero.id, input]]));
    };
    const speed = () => hero.buffs.overlocked?.stacks ?? 0;
    /** One use of a skill, and then nothing until this many ticks have passed. */
    const use = async (slot: 0 | 1 | 2, ticks: number) => {
        await act(1, { skill: slot });
        await act(ticks - 1);
    };
    return { hero, act, use, speed };
}

it('counts a swing once, however many enemies it hits and how often, and none that misses', async () => {
    const { use, speed } = start({ dummies: 3 });
    await use(2, 10);
    expect(speed()).toBe(0);
    await use(0, 10);
    expect(speed()).toBe(5);
    await use(1, 30);
    expect(speed()).toBe(10);
});

it('sinks swing by swing, each 4 s after it hit', async () => {
    const { use, act, speed } = start();
    await use(0, 60);
    await use(0, 60);
    await use(0, 60);
    expect(speed()).toBe(15);
    const sinking: number[] = [];
    for (let second = 0; second < 4; second++) {
        await act(61 - Number(second > 0));
        sinking.push(speed());
    }
    expect(sinking).toEqual([10, 5, 0, 0]);
});

it('stops at 150%, and still sinks gradually from there', async () => {
    const { act, speed } = start();
    let most = 0;
    for (let tick = 0; tick < 200; tick++) {
        await act(1, { skill: 0 });
        most = Math.max(most, speed());
    }
    expect(most).toBe(150);
    expect(speed()).toBe(150);
    const seen = new Set<number>();
    for (let tick = 0; tick < 245; tick++) {
        await act(1);
        seen.add(speed());
    }
    expect(speed()).toBe(0);
    expect(seen.size).toBeGreaterThan(10);
});

it('does nothing with the off-hand full, and stops as soon as it is', async () => {
    const full = start({ isOffHandFull: true });
    await full.use(0, 10);
    expect(full.speed()).toBe(0);
    const { use, act, speed } = start();
    await use(0, 10);
    expect(speed()).toBe(5);
    await act(1, { item: { type: 'equip', item: 91 } });
    expect(speed()).toBe(0);
});
