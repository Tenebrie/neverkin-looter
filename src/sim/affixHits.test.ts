import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { lifeline, ofTheLifeline } from '../content/affixes/ofTheLifeline.ts';
import { ofTheOpening } from '../content/affixes/ofTheOpening.ts';
import { ofTheSidestep } from '../content/affixes/ofTheSidestep.ts';
import { defineAffix } from './affixes.ts';
import { giveBuff } from './buffs.ts';
import type { Content, DamageTypeDef } from './content.ts';
import type { SimEvent } from './events.ts';
import type { AffixState, Item, SlotDef } from './items.ts';
import { createSimulation } from './simulation.ts';
import type { DamageType } from './stats.ts';
import { DAMAGE_TYPES } from './stats.ts';
import type { ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

// What affixes do to hits and with what they remember, in a running simulation.

const slot = (name: string): SlotDef => ({
    name,
    label: name,
    takes: name,
    at: { x: 0, y: 0 },
    size: { width: 2, height: 2 },
});

/** What the static of each hit left, as its effect saw it. */
let builtUp: number[] = [];

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            team: 'players',
            radius: 0.5,
            moveSpeed: 5,
            acceleration: 1000,
            maxHealth: 100,
            skills: ['poke', 'lob', 'flurry', 'zap'],
            dodge: 'roll',
            body: { slots: [slot('hands')], size: { width: 4, height: 4 } },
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
            windup: 0,
            recovery: 0.05,
            moveFactor: 0,
            area: { range: 3, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) void ctx.damage(target, 100, { direct: true });
            },
        },
        // Lands a while after it is thrown, as a grenade or a spear does.
        lob: {
            windup: 0,
            recovery: 0.05,
            moveFactor: 0,
            area: { range: 3, arc: Math.PI * 2 },
            async execute(ctx) {
                const [target] = ctx.targets();
                await ctx.wait(0.4);
                if (target) void ctx.damage(target, 100, { direct: true });
            },
        },
        // Four hits, one every 0.6 s, the last of them 1.8 s after the first.
        flurry: {
            windup: 0,
            recovery: 0.05,
            moveFactor: 0,
            area: { range: 3, arc: Math.PI * 2 },
            async execute(ctx) {
                const [target] = ctx.targets();
                for (let hit = 0; hit < 4; hit++) {
                    if (target) void ctx.damage(target, 100, { direct: true });
                    await ctx.wait(0.6);
                }
            },
        },
        // As the lob, but static, which builds up and strikes.
        zap: {
            windup: 0,
            recovery: 0.05,
            moveFactor: 0,
            damageType: 'static',
            area: { range: 3, arc: Math.PI * 2 },
            async execute(ctx) {
                const [target] = ctx.targets();
                await ctx.wait(0.4);
                if (target) void ctx.damage(target, 100, { direct: true });
            },
        },
        roll: {
            windup: 0,
            recovery: 0.1,
            cooldown: 1,
            moveFactor: 1,
            area: { range: 0, arc: 0 },
            execute() {},
        },
    },
    damageTypes: {
        ...(Object.fromEntries(
            DAMAGE_TYPES.map((type) => [type, { name: type, theme: { hot: 0, main: 0, deep: 0 } }]),
        ) as Record<DamageType, DamageTypeDef>),
        static: {
            name: 'Static',
            theme: { hot: 0, main: 0, deep: 0 },
            onHit(ctx, amount) {
                builtUp.push(amount);
                ctx.strike(0.5, 10);
            },
        },
    },
    buffs: { guarded: { seconds: 1000, damageTaken: 0.5 }, lifeline },
    items: { gloves: { name: 'gloves', wornOn: 'hands', shape: ['#'], icon: '' } },
    affixes: {
        ofTheSidestep,
        ofTheOpening,
        ofTheLifeline,
        // Remembers its hits and its kills, and its hits can kill.
        ofReaping: defineAffix<AffixState & { hits: number; kills: number }>({
            name: 'of Reaping',
            kind: 'suffix',
            family: 'reaping',
            rollsOn: ['hands'],
            tiers: [{ level: 1, min: 1, max: 1 }],
            state: { hits: 0, kills: 0 },
            react: {
                hit(ctx, { target }) {
                    ctx.state.hits++;
                    ctx.damage(target, 1_000_000, { physical: 1 });
                },
                kill(ctx) {
                    ctx.state.kills++;
                },
            },
        }),
        // Hits whoever is near for 1, every tick, as an item.
        ofThorns: defineAffix({
            name: 'of Thorns',
            kind: 'suffix',
            family: 'thorns',
            rollsOn: ['hands'],
            tiers: [{ level: 1, min: 1, max: 1 }],
            react: {
                update(ctx) {
                    for (const target of ctx.opponentsNear(ctx.wearer.position, 3))
                        ctx.damage(target, ctx.value, { physical: 1 }, { quiet: true });
                },
            },
        }),
    },
};

function arena(affixes?: Item['affixes'], state?: Item['state']) {
    builtUp = [];
    const world = createWorld();
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const dummy = spawnActor(world, content, 'dummy', { x: 1.5, y: 0 });
    const gloves: Item = {
        id: 500,
        kind: 'gloves',
        ...(affixes && { affixes }),
        ...(state && { state }),
    };
    hero.inventory = { bag: [], worn: { hands: gloves } };
    const hits: (SimEvent & { type: 'hit' })[] = [];
    const step = async (skill?: ActorInput['skill']) => {
        const input: ActorInput = {
            move: { x: 0, y: 0 },
            aim: { x: 1.5, y: 0 },
            ...(skill !== undefined && { skill }),
        };
        for (const event of await simulation.step(new Map([[hero.id, input]])))
            if (event.type === 'hit' && event.target === dummy.id) hits.push(event);
    };
    const wait = async (ticks: number) => {
        for (let tick = 0; tick < ticks; tick++) await step();
    };
    /** What skills dealt, leaving out what items and strikes did. */
    const skillHits = () =>
        hits.filter(({ cause }) => cause === undefined).map(({ amount }) => Math.round(amount));
    return { world, hero, dummy, gloves, hits, skillHits, step, wait };
}

describe('of the Sidestep: "The next hit within 1.5 s of a dodge" deals 25% more', () => {
    const sidestep = [{ id: 'ofTheSidestep', value: 25 }];

    it('still readies the next hit when something thrown before the dodge lands first', async () => {
        const { hits, step, wait } = arena(sidestep);
        // Thrown, then a dodge while it is in the air.
        await step(1);
        await wait(6);
        await step('dodge');
        // It lands, 0.4 s after it was thrown, without the bonus, as it was thrown before.
        await wait(30);
        expect(hits.map(({ amount }) => amount)).toEqual([100]);
        // The next hit of a skill used after the dodge, well within 1.5 s of it.
        await step(0);
        await wait(2);
        expect(hits[1]?.amount).toBeCloseTo(125, 5);
    });

    it('gives the bonus to the next hit only, not to every hit of the skill', async () => {
        const { hits, step, wait } = arena(sidestep);
        await step('dodge');
        await wait(10);
        await step(2);
        await wait(150);
        expect(hits.map(({ amount }) => Math.round(amount))).toEqual([125, 100, 100, 100]);
    });

    it('gives nothing to a hit later than 1.5 s after the dodge', async () => {
        const { skillHits, step, wait } = arena(sidestep);
        await step('dodge');
        await wait(95);
        await step(0);
        await wait(2);
        expect(skillHits()).toEqual([100]);
    });

    it('is neither given to nor spent by what items and strikes deal', async () => {
        const { hits, skillHits, step, wait } = arena([...sidestep, { id: 'ofThorns', value: 1 }]);
        // Thrown before the dodge, it lands after it and strikes.
        await step(3);
        await wait(6);
        await step('dodge');
        await wait(30);
        await step(0);
        await wait(2);
        expect(skillHits()).toEqual([100, 125]);
        const strikes = hits.filter(({ cause }) => cause === 'strike').map(({ amount }) => amount);
        expect(strikes).toEqual([10]);
        const thorns = hits.filter(({ cause }) => cause === 'item').map(({ amount }) => amount);
        expect(thorns.length).toBeGreaterThan(30);
        expect(new Set(thorns)).toEqual(new Set([1]));
    });

    it('counts towards what the hit builds up', async () => {
        const { skillHits, step, wait } = arena(sidestep);
        await step('dodge');
        await wait(10);
        await step(3);
        await wait(30);
        expect(skillHits()).toEqual([125]);
        expect(builtUp.map(Math.round)).toEqual([125]);
    });
});

describe('of the Opening: "The first hit on each enemy deals 40% more"', () => {
    it('deals 40% more of what the hit dealt, against an enemy that takes less damage', async () => {
        const { dummy, hits, step, wait } = arena([{ id: 'ofTheOpening', value: 40 }]);
        giveBuff(content, dummy, 'guarded', 0);
        await step(0);
        await wait(3);
        const dealt = hits.reduce((sum, { amount }) => sum + amount, 0);
        // The hit deals 50 of its 100; the first hit on it should deal 40% more, 70 in all.
        expect(hits[0]?.amount).toBeCloseTo(50, 5);
        expect(dealt).toBeCloseTo(70, 5);
    });

    it('remembers the last 256 enemies it hit', async () => {
        const before = Array.from({ length: 200 }, (_, index) => 1000 + index);
        const { gloves, hits, step, wait } = arena([{ id: 'ofTheOpening', value: 40 }], {
            version: 1,
            affixes: { ofTheOpening: { hit: before } },
        });
        await step(0);
        await wait(3);
        expect(hits.map(({ amount }) => Math.round(amount))).toEqual([100, 40]);
        const { hit } = gloves.state?.affixes.ofTheOpening as { hit: number[] };
        expect(hit).toHaveLength(201);
        expect(hit[0]).toBe(1000);
    });
});

describe('what affixes remember', () => {
    it('keeps what a reaction wrote while another reaction of the same affix ran', async () => {
        const { hero, step, wait } = arena([{ id: 'ofReaping', value: 1 }]);
        await step(0);
        await wait(3);
        const gloves = hero.inventory?.worn.hands;
        // One hit, which killed.
        expect(gloves?.state?.affixes.ofReaping).toEqual({ hits: 1, kills: 1 });
        expect(gloves?.state?.version).toBe(2);
    });
});

describe('of the Lifeline: "When a friend within 8 m falls below 30% health"', () => {
    it('throws its barrier as a friend falls low, not while they stay low', async () => {
        const { world, gloves, wait } = arena([{ id: 'ofTheLifeline', value: 20 }]);
        const friend = spawnActor(world, content, 'hero', { x: -2, y: 0 });
        const thrownAt = () => (gloves.state?.affixes.ofTheLifeline as { at: number | null }).at;
        await wait(2);
        friend.health = 25;
        await wait(1);
        expect(friend.buffs.lifeline?.stacks).toBe(20);
        const first = thrownAt();
        expect(first).not.toBeNull();
        // Low for longer than it waits between throws, and nothing more.
        await wait(17 * 60);
        expect(friend.buffs.lifeline).toBeUndefined();
        expect(thrownAt()).toBe(first);
        // Up and down again.
        friend.health = 50;
        await wait(1);
        friend.health = 25;
        await wait(1);
        expect(friend.buffs.lifeline?.stacks).toBe(20);
        const second = thrownAt();
        expect(second).toBeGreaterThan(first ?? Infinity);
        // Falling again so soon throws nothing.
        friend.health = 50;
        await wait(1);
        friend.health = 25;
        await wait(1);
        expect(thrownAt()).toBe(second);
    });

    it('waits for a friend who was already low when it was put on to rise and fall again', async () => {
        const { world, gloves, wait } = arena([{ id: 'ofTheLifeline', value: 20 }]);
        const friend = spawnActor(world, content, 'hero', { x: -2, y: 0 });
        friend.health = 25;
        await wait(3);
        expect(friend.buffs.lifeline).toBeUndefined();
        expect(gloves.state?.affixes.ofTheLifeline).toEqual({ at: null, low: [friend.id] });
    });
});
