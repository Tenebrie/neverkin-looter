import { setImmediate } from 'node:timers/promises';
import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from '../sim/content.ts';
import { controlActor } from '../sim/control.ts';
import type { SimEvent } from '../sim/events.ts';
import { createGroundSource } from '../sim/ground.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { ActorInput } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { createSkillPrediction } from './prediction.ts';

const skill = { windup: 0, recovery: 0.05, moveFactor: 0, area: { range: 3, arc: Math.PI * 2 } };
const body = { radius: 0.5, moveSpeed: 0, acceleration: 1 };

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: { ...body, team: 'players', maxHealth: 100, skills: ['drum', 'box'] },
        dummy: { ...body, team: 'monsters', maxHealth: 1e6, skills: [] },
    },
    skills: {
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
        /** With the times of Hoofboxing, whose shortest use is three beats long. */
        box: {
            ...{ ...skill, windup: 0.22, recovery: 0.36 },
            channel: { every: 1, pay: () => true },
            async execute(ctx) {
                do {
                    for (const target of ctx.targets())
                        void ctx.damage(target, 100, { direct: true });
                    await ctx.waitForNextAttack(0.12);
                } while (ctx.isInUse());
            },
        },
    },
};

/** Holds a skill for so many ticks, as `session.ts` does it without lag, and counts its hits. */
async function hold(slot: 0 | 1, ticks: number) {
    const world = createWorld();
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const dummy = spawnActor(world, content, 'dummy', { x: 1.5, y: 0 });
    let [served, predicted] = [0, 0];
    const isOurs = (event: SimEvent) => event.type === 'hit' && event.source === hero.id;
    const ground = createGroundSource(content)(world);
    const prediction = createSkillPrediction(
        content,
        (event) => {
            if (isOurs(event)) predicted++;
        },
        () => ground,
    );
    const player = structuredClone(hero);
    for (let tick = 0; tick < ticks + 80; tick++) {
        const input: ActorInput = {
            move: { x: 0, y: 0 },
            aim: { x: 1.5, y: 0 },
            ...(tick < ticks && { skill: slot }),
        };
        prediction.tick(player, [structuredClone(dummy)]);
        controlActor(player, input, content, ground, (action, late) =>
            prediction.start(player, action, late),
        );
        await setImmediate();
        for (const event of await simulation.step(new Map([[hero.id, input]])))
            if (isOurs(event)) served++;
    }
    return { ticks, served, predicted };
}

it.each([
    ['a quick channel', 0],
    ['one with the times of Hoofboxing', 1],
] as const)('foresees no hit too many, however long %s is held', async (_, slot) => {
    const all = [];
    for (let ticks = 1; ticks <= 90; ticks++) all.push(await hold(slot, ticks));
    expect(all.filter(({ served, predicted }) => served !== predicted)).toEqual([]);
});
