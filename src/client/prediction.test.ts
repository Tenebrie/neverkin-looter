import { setImmediate } from 'node:timers/promises';
import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { defineAffix } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { controlActor } from '../sim/control.ts';
import type { SimEvent } from '../sim/events.ts';
import { createGroundSource } from '../sim/ground.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { ActorInput } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { createSkillPrediction } from './prediction.ts';

const skill = { windup: 0, recovery: 0.05, moveFactor: 0, area: { range: 3, arc: Math.PI * 2 } };

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            team: 'players',
            radius: 0.5,
            moveSpeed: 5,
            acceleration: 1000,
            maxHealth: 100,
            skills: ['poke', 'lob', 'flurry', 'drum'],
            dodge: 'roll',
            body: {
                slots: [
                    {
                        name: 'hands',
                        label: 'hands',
                        takes: 'hands',
                        at: { x: 0, y: 0 },
                        size: { width: 2, height: 2 },
                    },
                ],
                size: { width: 4, height: 4 },
            },
        },
        dummy: {
            team: 'monsters',
            radius: 0.5,
            moveSpeed: 0,
            acceleration: 0,
            maxHealth: 100_000,
            skills: [],
        },
    },
    skills: {
        poke: {
            ...skill,
            execute(ctx) {
                for (const target of ctx.targets()) void ctx.damage(target, 100, { direct: true });
            },
        },
        lob: {
            ...skill,
            async execute(ctx) {
                const [target] = ctx.targets();
                await ctx.wait(0.4);
                if (target) void ctx.damage(target, 100, { direct: true });
            },
        },
        flurry: {
            ...skill,
            async execute(ctx) {
                const [target] = ctx.targets();
                for (let hit = 0; hit < 4; hit++) {
                    if (target) void ctx.damage(target, 100, { direct: true });
                    await ctx.wait(0.6);
                }
            },
        },
        /** Goes on for as long as its button is held. */
        drum: {
            ...skill,
            channel: { every: 1, pay: () => true },
            async execute(ctx) {
                do {
                    for (const target of ctx.targets())
                        void ctx.damage(target, 100, { direct: true });
                    await ctx.waitForNextAttack(0.1);
                } while (ctx.isInUse());
            },
        },
        roll: { ...skill, recovery: 0.1, cooldown: 1, moveFactor: 1, execute() {} },
    },
    items: { gloves: { name: 'gloves', wornOn: 'hands', shape: ['#'], icon: '' } },
    affixes: {
        readied: defineAffix({
            ...{ name: 'Readied', kind: 'suffix', family: 'readied', rollsOn: { hands: 'any' } },
            tiers: [{ level: 1, min: 25, max: 25 }],
            afterDodge: {
                ...{ text: '', seconds: 1.5 },
                stats: (value) => ({ moreDamage: value / 100 }),
            },
        }),
    },
};

/** The same inputs on the server and in the client's prediction, and what each showed of its hits. */
async function play(inputs: (ActorInput['skill'] | undefined)[]) {
    const world = createWorld();
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const dummy = spawnActor(world, content, 'dummy', { x: 1.5, y: 0 });
    hero.inventory = {
        bag: [],
        worn: { hands: { id: 500, kind: 'gloves', affixes: [{ id: 'readied', value: 25 }] } },
    };
    const served: number[] = [];
    const predicted: number[] = [];
    const isOurs = (event: SimEvent) =>
        event.type === 'hit' && event.source === hero.id && event.target === dummy.id;
    const ground = createGroundSource(content)(world);
    const prediction = createSkillPrediction(
        content,
        (event) => {
            if (isOurs(event) && event.type === 'hit') predicted.push(Math.round(event.amount));
        },
        () => ground,
    );
    const player = structuredClone(hero);
    for (const skill of inputs) {
        const input: ActorInput = {
            move: { x: 0, y: 0 },
            aim: { x: 1.5, y: 0 },
            ...(skill !== undefined && { skill }),
        };
        prediction.tick(player, [structuredClone(dummy)]);
        controlActor(player, input, content, ground, (action, ticksLate) =>
            prediction.start(player, action, ticksLate),
        );
        await setImmediate();
        for (const event of await simulation.step(new Map([[hero.id, input]])))
            if (isOurs(event) && event.type === 'hit') served.push(Math.round(event.amount));
    }
    return { served, predicted };
}

const idle = (ticks: number) => Array.from({ length: ticks }, () => undefined);

it('predicts the hits after a dodge as the server deals them', async () => {
    // Thrown before the dodge and landing after it, then a skill after it, then one of four hits.
    const { served, predicted } = await play([
        1,
        ...idle(6),
        'dodge',
        ...idle(30),
        0,
        ...idle(70),
        'dodge',
        ...idle(10),
        2,
        ...idle(150),
    ]);
    expect(served).toEqual([100, 125, 125, 125, 125, 100]);
    expect(predicted).toEqual(served);
});

it('predicts every hit of a skill that is held, and none after it is let go', async () => {
    const held = Array.from({ length: 60 }, () => 3 as const);
    const { served, predicted } = await play([...held, ...idle(40), ...held, ...idle(40)]);
    expect(served.length).toBeGreaterThan(16);
    expect(predicted).toEqual(served);
});
