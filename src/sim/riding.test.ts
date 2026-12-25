import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { getStats } from './stats.ts';
import { getRarity, rollItem } from './affixes.ts';
import { createRng } from './rng.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const shape = { radius: 0.5, moveSpeed: 6, acceleration: 60, maxHealth: 40 };
const slots = [
    { name: 'back', label: 'Back', takes: 'back', silhouette: 'seat', at: { x: 0, y: 0 } },
].map((slot) => ({ ...slot, size: { width: 2, height: 2 } }));
const look = { name: 'capsule', color: 0, height: 1 } as const;
const createBody = (name: string) => ({
    ...{ name, ...shape, height: 1, slots, size: { width: 2, height: 2 } },
    models: { rider: { female: look }, beast: { female: look } },
});
const skill = { windup: 0.1, recovery: 0.1, moveFactor: 1 };
const seen: number[] = [];
const content = {
    room: { width: 60, height: 60 },
    actors: { foe: { ...shape, team: 'monsters', skills: [] } },
    classes: {
        rider: { name: 'Rider', team: 'players', skills: ['burst', 'dash'], bodies: ['human'] },
        beast: { name: 'Beast', team: 'players', skills: ['burst'], bodies: ['deer'] },
    },
    bodies: { human: createBody('Human'), deer: createBody('Deer') },
    skills: {
        burst: {
            ...skill,
            area: { range: 2, arc: Math.PI * 2 },
            execute(ctx: { user: Actor; opponents: (at: object, radius: number) => unknown[] }) {
                seen.push(ctx.opponents(ctx.user.position, 2).length);
            },
        },
        dash: {
            ...skill,
            area: { range: 1, arc: 1 },
            carries: { by: 'dash', speed: () => 20, steering: 'none' },
            execute() {},
        },
    },
    buffs: { riding: { name: 'Riding' } },
    items: {
        saddle: {
            ...{ name: 'Saddle', icon: 'M0 0Z', shape: ['#'], wornOn: 'back', drop: 1 },
            seat: { fits: ['human'], gives: 'riding' },
            inherent: ['heavy', 'wide', 'fast'],
        },
    },
    affixes: {
        heavy: {
            ...{ name: 'Heavy', kind: 'prefix', family: 'heavy', rollsOn: { back: 'any' } },
            tiers: [{ level: 1, min: 20, max: 20 }],
            stats: (value: number) => ({ movementSpeed: -value / 100 }),
        },
        wide: {
            ...{ name: 'Wide', kind: 'suffix', family: 'wide', rollsOn: { back: 'any' } },
            tiers: [{ level: 1, min: 50, max: 50 }],
            forRider: (value: number) => ({ areaOfEffect: value / 100 }),
        },
        fast: {
            ...{ name: 'Fast', kind: 'suffix', family: 'fast', rollsOn: { back: 'any' } },
            tiers: [{ level: 1, min: 1, max: 1 }],
            forRider: (value: number, { pace }: { pace: number }) => ({ moreDamage: value * pace }),
        },
    },
} as unknown as Content;

const setup = () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const beast = spawnActor(world, content, 'beast', { x: 0, y: 0 });
    const rider = spawnActor(world, content, 'rider', { x: 1, y: 0 });
    const saddle = {
        ...{ id: 900, ...rollItem(content, 'saddle', 1, 'common', createRng(1)) },
    };
    beast.inventory = { bag: [], worn: { back: saddle } };
    const run = async (ticks: number, inputs: [Actor, Partial<ActorInput>][] = []) => {
        for (let tick = 0; tick < ticks; tick++)
            await simulation.step(
                new Map(
                    inputs.map(([actor, input]) => [
                        actor.id,
                        { move: { x: 0, y: 0 }, aim: { x: 9, y: 0 }, ...input },
                    ]),
                ),
            );
    };
    const hopOn = () => run(1, [[rider, { ride: beast.id }]]);
    return { world, simulation, beast, rider, run, hopOn };
};

it('takes a rider wherever the mount goes, whatever keys they press', async () => {
    const { beast, rider, run, hopOn } = setup();
    await hopOn();
    expect(rider.ridesOn).toBe(beast.id);
    expect(rider.buffs.riding).toBeDefined();
    await run(40, [
        [beast, { move: { x: 1, y: 0 } }],
        [rider, { move: { x: -1, y: 0 } }],
    ]);
    expect(beast.position.x).toBeGreaterThan(2);
    expect(rider.position).toEqual(beast.position);
});

it('lets a rider use skills, which move them nowhere', async () => {
    const { beast, rider, run, hopOn } = setup();
    await hopOn();
    await run(1, [[rider, { skill: 1 }]]);
    expect(rider.action?.skill).toBe('dash');
    await run(12);
    expect(rider.position).toEqual(beast.position);
    expect(beast.position.x).toBeCloseTo(0);
});

it('gives the rider what the saddle has for them, by how fast the mount is', async () => {
    const { rider, beast, hopOn, run } = setup();
    await hopOn();
    expect(getStats(content, rider).moreDamage).toBeCloseTo(0.8);
    expect(getStats(content, rider).areaOfEffect).toBeCloseTo(0.5);
    expect(getStats(content, beast).moreDamage).toBe(0);
    await run(1, [[rider, { ride: 'off' }]]);
    expect(getStats(content, rider).moreDamage).toBe(0);
    expect(rider.buffs.riding).toBeUndefined();
});

it('makes areas cover half as much ground again', async () => {
    const { world, rider, hopOn, run } = setup();
    // Its edge is 2.3 away: further than 2, and closer than 2 times the root of 1.5, which is 2.45.
    const foe = spawnActor(world, content, 'foe', { x: 0, y: 2.8 });
    rider.position = { x: 0, y: 0 };
    seen.length = 0;
    await run(12, [[rider, { skill: 0 }]]);
    const before = seen[0];
    await hopOn();
    await run(20);
    seen.length = 0;
    foe.position = { x: 0, y: 2.8 };
    await run(12, [[rider, { skill: 0 }]]);
    expect([before, seen[0]]).toEqual([0, 1]);
});

it.each<[string, (parts: ReturnType<typeof setup>) => void]>([
    ['the saddle is taken off', ({ beast }) => (beast.inventory = { bag: [], worn: {} })],
    ['the mount dies', ({ beast }) => (beast.health = 0)],
    [
        'the mount leaves',
        ({ world, beast }) => (world.actors = world.actors.filter((one) => one !== beast)),
    ],
])('puts the rider down when %s', async (_name, happen) => {
    const parts = setup();
    await parts.hopOn();
    happen(parts);
    await parts.run(1);
    expect(parts.rider.ridesOn).toBeUndefined();
    expect(parts.rider.buffs.riding).toBeUndefined();
});

it('puts someone back on their own feet who left while riding', async () => {
    const { world, rider, run, simulation, hopOn } = setup();
    await hopOn();
    const absence = simulation.removeActor(rider.id);
    if (!absence) throw new Error('They were there');
    const back = spawnActor(world, content, 'rider', { x: 0, y: 0 });
    simulation.resume(back, absence);
    await run(1);
    expect(back.ridesOn).toBeUndefined();
    expect(back.buffs).toEqual({});
});

it('carries one humanoid ally in reach, and nobody else', async () => {
    const { world, beast, rider, run, hopOn } = setup();
    const other = spawnActor(world, content, 'rider', { x: 0, y: 1 });
    const deer = spawnActor(world, content, 'beast', { x: 0, y: -1 });
    await run(1, [[deer, { ride: beast.id }]]);
    expect(deer.ridesOn).toBeUndefined();
    rider.position = { x: 9, y: 0 };
    await hopOn();
    expect(rider.ridesOn).toBeUndefined();
    rider.position = { x: 1, y: 0 };
    await hopOn();
    await run(1, [[other, { ride: beast.id }]]);
    expect([rider.ridesOn, other.ridesOn]).toEqual([beast.id, undefined]);
    // Without a saddle there is nowhere to sit.
    await run(1, [[other, { ride: rider.id }]]);
    expect(other.ridesOn).toBeUndefined();
});

it('always has its own affixes, however common it was asked to be', () => {
    for (let seed = 0; seed < 20; seed++) {
        const item = rollItem(content, 'saddle', 1, 'common', createRng(seed));
        expect(item.affixes?.map(({ id }) => id).sort()).toEqual(['fast', 'heavy', 'wide']);
        expect(getRarity(item)).toBe('rare');
    }
});
