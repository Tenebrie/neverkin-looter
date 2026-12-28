import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { defineAffix } from './affixes.ts';
import { giveBuff } from './buffs.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, spawnActor } from './world.ts';

const hero: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 1000 },
    skills: ['mend', 'wait'],
    body: {
        slots: [
            {
                ...{ name: 'hands', label: 'Hands', takes: 'hands' },
                ...{ at: { x: 0, y: 0 }, size: { width: 1, height: 1 } },
            },
        ],
        size: { width: 2, height: 2 },
    },
};
const still: SkillDef = {
    ...{ windup: 0, recovery: 0.1, moveFactor: 0, area: { range: 5, arc: Math.PI * 2 } },
    execute() {},
};
const affix = { kind: 'prefix', rollsOn: {}, tiers: [{ level: 1, min: 1, max: 1 }] } as const;
const content: Content = {
    room: { width: 20, height: 20 },
    actors: { hero, healer: { ...hero, stats: { healingPower: 50 } } },
    skills: {
        mend: {
            ...still,
            execute(ctx) {
                for (const friend of ctx.friends(ctx.user.position, 5)) {
                    ctx.heal(friend, 100);
                    ctx.give(friend, 'mending', { healing: 40 });
                }
            },
        },
        wait: still,
    },
    buffs: {
        mending: { seconds: 1 },
        tended: { seconds: 0.2, react: { pulse: (ctx) => ctx.heal(ctx.self, 10) } },
        regenerating: { stats: { naturalHealthRecovery: 60 } },
    },
    items: { gloves: { name: 'Gloves', icon: '', shape: ['#'], wornOn: 'hands' } },
    affixes: {
        caring: defineAffix({
            ...{ ...affix, name: 'Caring', family: 'caring' },
            react: { update: (ctx) => ctx.heal(ctx.self, ctx.value) },
        }),
    },
    levels: {
        thresholds: Array.from({ length: 20 }, (_, index) => index + 1),
        worth: { ordinary: 0, ranks: {} },
    },
};

function start(kind: string, experience = 0) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const healer = spawnActor(world, content, kind, { x: 0, y: 0 });
    healer.experience = experience;
    const friend = spawnActor(world, content, 'hero', { x: 2, y: 0 });
    for (const one of [healer, friend]) one.health = 100;
    const step = async (ticks: number, skill?: 0) => {
        const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };
        for (let tick = 0; tick < ticks; tick++) {
            const now = tick === 0 && skill !== undefined ? { ...input, skill } : input;
            await simulation.step(new Map([[healer.id, now]]));
        }
    };
    return { healer, friend, step };
}

it('of a skill grows with the Healing Power of whoever used it, at once and over time', async () => {
    const mend = async (kind: string, experience?: number) => {
        const { healer, friend, step } = start(kind, experience);
        await step(1, 0);
        const now = [healer.health - 100, friend.health - 100];
        await step(70);
        return [...now, healer.health - 100, friend.health - 100].map(Math.round);
    };
    expect(await mend('hero')).toEqual([100, 100, 140, 140]);
    expect(await mend('healer')).toEqual([150, 150, 210, 210]);
    // The same points are worth half ten levels later.
    expect(await mend('healer', 10)).toEqual([125, 125, 175, 175]);
});

it('of an affix and of a buff grows with that of whoever has the one and gave the other', async () => {
    const { healer, friend, step } = start('healer');
    healer.inventory = {
        bag: [],
        worn: { hands: { id: 9, kind: 'gloves', affixes: [{ id: 'caring', value: 10 }] } },
    };
    await step(1);
    expect(healer.health).toBe(115);
    giveBuff(content, friend, 'tended', healer.id);
    await step(20);
    expect(friend.health).toBe(115);
});

it('that nobody brings about stays as it is', async () => {
    const { healer, step } = start('healer');
    giveBuff(content, healer, 'regenerating', healer.id);
    await step(60);
    expect(healer.health).toBeCloseTo(160, 5);
});
