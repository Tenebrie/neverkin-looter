import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { AilmentContext, StrikeAmount } from './ailments.ts';
import { createAilments } from './ailments.ts';
import type { Attack } from './combat.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content } from './content.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { DamageType } from './stats.ts';
import type { ActorInput, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, acceleration: 1000, maxHealth: 100 };
const hero: ActorDef = {
    ...body,
    team: 'players',
    moveSpeed: 6,
    skills: ['zap', 'roll', 'spark', 'punch'],
    stats: { attackDamage: 3, spellPower: 4 },
};
const monster: ActorDef = { ...body, team: 'monsters', moveSpeed: 3, skills: [] };

/** What each type was told, in the order it was told. */
let seen: [DamageType, number][] = [];
/** What cold was told about the hit and whoever dealt it. */
let told: { strength: number; attack: number; spell: number }[] = [];

// Cold marks whoever it hits, and static strikes them and their friends once it builds up to 2.
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero,
        // A third of what it deals is cold.
        mixed: { ...hero, types: { physical: 2, cold: 1 } },
        powerless: { ...hero, types: { physical: 2, cold: 1 }, stats: {} },
        dummy: monster,
        shielded: { ...monster, stats: { barrier: 4 } },
        walled: { ...monster, stats: { barrier: 50 } },
    },
    skills: {
        zap: {
            windup: 0,
            recovery: 1 / TICK_RATE,
            moveFactor: 1,
            area: { range: 3, arc: Math.PI * 2 },
            damageType: 'cold',
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
        punch: {
            windup: 0,
            recovery: 1 / TICK_RATE,
            moveFactor: 1,
            area: { range: 3, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 9);
            },
        },
        spark: {
            windup: 0,
            recovery: 1 / TICK_RATE,
            moveFactor: 1,
            area: { range: 3, arc: Math.PI * 2 },
            damageType: 'static',
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
        roll: {
            windup: 0,
            recovery: 10 / TICK_RATE,
            moveFactor: 1,
            area: { range: 1, arc: Math.PI * 2 },
            dodges: 5 / TICK_RATE,
            execute() {},
        },
    },
    buffs: {
        marked: { maxStacks: 99 },
        frosty: { stats: { coldIncreased: 0.5 } },
        charged: { seconds: 5, maxStacks: 99, shedByDodging: true },
        ticking: {
            seconds: 5,
            react: { pulse: (_, step) => void seen.push(['physical', step]) },
        },
    },
    damageTypes: {
        physical: { name: 'Physical', theme: { hot: 0, main: 0, deep: 0 } },
        kinetic: { name: 'Kinetic', theme: { hot: 0, main: 0, deep: 0 } },
        fire: { name: 'Fire', theme: { hot: 0, main: 0, deep: 0 } },
        cold: {
            name: 'Cold',
            theme: { hot: 0, main: 0, deep: 0 },
            onHit(ctx, amount) {
                seen.push(['cold', amount]);
                told.push({
                    strength: ctx.strength,
                    attack: ctx.power('attack'),
                    spell: ctx.power('spell'),
                });
                ctx.give('marked');
            },
        },
        static: {
            name: 'Static',
            theme: { hot: 0, main: 0, deep: 0 },
            onHit(ctx, amount) {
                seen.push(['static', amount]);
                ctx.give('charged');
                if (ctx.stacksOf('charged') < 2) return;
                ctx.take('charged');
                ctx.strike(2, { target: 7, nearby: 7, jumps: 0.5 });
            },
        },
        nature: { name: 'Nature', theme: { hot: 0, main: 0, deep: 0 } },
        force: { name: 'Force', theme: { hot: 0, main: 0, deep: 0 } },
        spirit: { name: 'Spirit', theme: { hot: 0, main: 0, deep: 0 } },
        life: { name: 'Life', theme: { hot: 0, main: 0, deep: 0 }, heals: 0 },
    },
};

const still: Vec2 = { x: 0, y: 0 };
const zap: ActorInput = { move: still, aim: { x: 100, y: 0 }, skill: 0 };
const roll: ActorInput = { move: { x: 1, y: 0 }, aim: { x: 100, y: 0 }, skill: 1 };
const spark: ActorInput = { move: still, aim: { x: 100, y: 0 }, skill: 2 };
const wait: ActorInput = { move: still, aim: { x: 100, y: 0 } };

function setup() {
    seen = [];
    told = [];
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const player = spawnActor(world, content, 'hero', still);
    const add = (kind: string, x: number, y: number) => spawnActor(world, content, kind, { x, y });
    const run = async (ticks: number, input: ActorInput = wait) => {
        const events: SimEvent[] = [];
        for (let i = 0; i < ticks; i++) {
            events.push(...(await simulation.step(new Map([[player.id, input]]))));
        }
        return events;
    };
    return { world, simulation, player, add, run };
}

describe('damage types', () => {
    it('leave their effects with what got through, and nothing if the barrier took it all', async () => {
        const { add, run } = setup();
        const target = add('shielded', 1, 0);
        target.barrier = 4;
        await run(1, zap);
        // The barrier of 4 took part of it.
        expect(seen).toEqual([['cold', 6]]);
        expect(target.buffs.marked).toMatchObject({ stacks: 1 });
        target.position = { x: 20, y: 20 };
        seen = [];
        add('walled', 1, 0).barrier = 50;
        await run(3, zap);
        expect(seen).toEqual([]);
    });

    it('learn how strong what reached is for whoever dealt it, and what the powers of whoever dealt it come to', async () => {
        const { player, add, run } = setup();
        player.buffs = { frosty: { stacks: 1, ticksLeft: Infinity, source: 0 } };
        add('shielded', 1, 0).barrier = 4;
        await run(1, zap);
        // 11 of 15 got past the barrier, and cold is increased by half.
        expect(told).toHaveLength(1);
        expect(told[0]!.strength).toBeCloseTo(11 / 6);
        expect(told[0]!.attack).toBeCloseTo(4.5);
        expect(told[0]!.spell).toBeCloseTo(6);
    });

    it.each([
        // 3 of 9 are cold, for a spell power of 4.
        ['mixed', 3 / 4],
        // Next to the whole hit, as there is no power to go by.
        ['powerless', 1 / 3],
    ])('learn it only of their own part of the hit, from someone %s', async (kind, strength) => {
        const { world, simulation, add } = setup();
        const hitter = spawnActor(world, content, kind, still);
        add('dummy', 1, 0);
        await simulation.step(new Map([[hitter.id, { ...zap, skill: 3 }]]));
        expect(told).toHaveLength(1);
        expect(told[0]!.strength).toBeCloseTo(strength);
    });

    it('can strike the target and its friends, without setting off more strikes', async () => {
        const { player, add, run } = setup();
        const near = add('dummy', 1, 0);
        const friend = add('dummy', 2.5, 0);
        const far = add('dummy', 10, 0);
        await run(1, spark);
        await run(2);
        const events = await run(1, spark);
        const strikes = events.filter((event) => event.type === 'explosion');
        // Both built up to a strike with the second spark, and each strike reached the other.
        expect(strikes).toHaveLength(4);
        expect(strikes[0]).toMatchObject({ source: player.id, damageType: 'static' });
        // Each took half of its own strike and half of the other's.
        expect(near.health).toBe(100 - 10 - 10 - 7);
        expect(friend.health).toBe(100 - 10 - 10 - 7);
        expect(far.health).toBe(100);
        expect(player.health).toBe(100);
    });

    it('can be shed by dodging', async () => {
        const { player, run } = setup();
        player.buffs = { charged: { stacks: 1, ticksLeft: 100, source: 0 } };
        await run(3, roll);
        expect(player.buffs.charged).toBeUndefined();
    });

    it('update their buffs four times a second', async () => {
        const { player, run } = setup();
        player.buffs = { ticking: { stacks: 1, ticksLeft: 300, source: 0 } };
        await run(TICK_RATE);
        expect(seen).toHaveLength(4);
        expect(seen[0]?.[1]).toBeCloseTo(0.25);
    });
});

describe('what a damage type is told of a hit', () => {
    /** Someone hits for 6 of one type. Returns what the type was told, and the engine that struck. */
    function hit(hitterStats: ActorDef['stats'], targetKind: string, type: DamageType = 'cold') {
        const contexts: AilmentContext[] = [];
        const types = content.damageTypes!;
        const listening: Content = {
            ...content,
            powerWorth: { spell: 0.5 },
            actors: { ...content.actors, hitter: { ...hero, stats: hitterStats ?? {} } },
            damageTypes: {
                ...types,
                [type]: { ...types[type], onHit: (ctx: AilmentContext) => contexts.push(ctx) },
            },
        };
        const world = createWorld(1);
        const hitter = spawnActor(world, listening, 'hitter', { x: 10, y: 10 });
        const target = spawnActor(world, listening, targetKind, { x: 12, y: 10 });
        const events: SimEvent[] = [];
        const attacks: Attack[] = [];
        const combat = { attack: (attack: Attack) => attacks.push(attack), sees: () => true };
        const ailments = createAilments(
            listening,
            world,
            () => combat as never,
            (event) => events.push(event),
            (action) => action(),
        );
        ailments.hit(target, hitter.id, { [type]: { amount: 6, share: 1 } });
        const [ctx] = contexts;
        if (!ctx) throw new Error('It was told nothing');
        const add = (x: number, y: number) => spawnActor(world, listening, 'dummy', { x, y });
        return { ctx, hitter, target, add, events, attacks };
    }

    it('says whether a player was hit, whom statuses spare', () => {
        expect(hit({}, 'dummy').ctx.isPlayer).toBe(false);
        expect(hit({}, 'hero').ctx.isPlayer).toBe(true);
    });

    it('makes a status stronger by the stat of its own type', () => {
        const stats = { coldStatus: 0.5, fireStatus: 2 };
        expect(hit(stats, 'dummy').ctx.statusPower).toBe(1.5);
        expect(hit(stats, 'dummy', 'fire').ctx.statusPower).toBe(3);
        expect(hit(stats, 'dummy', 'nature').ctx.statusPower).toBe(1);
        expect(hit(stats, 'dummy', 'life').ctx.statusPower).toBe(1);
    });

    it('measures a hit by whichever power is worth more', () => {
        // Each point of spell power is worth half.
        expect(hit({ attackDamage: 3, spellPower: 8 }, 'dummy').ctx.strength).toBeCloseTo(6 / 4);
        expect(hit({ attackDamage: 3, spellPower: 4 }, 'dummy').ctx.strength).toBeCloseTo(6 / 3);
    });

    const all: StrikeAmount = { target: 10, nearby: 20, jumps: 0.5 };
    const listStruck = (attacks: readonly Attack[]) =>
        attacks.map(({ target, amount }) => [target.id, amount]);

    it('strikes the living around the target, whichever way they are, as far as its circle touches them', () => {
        const { ctx, target, add, attacks } = hit({}, 'dummy');
        // Their radius is 0.5.
        const near = [add(12, 12.4), add(12, 7.6), add(14.4, 10), add(9.6, 10)];
        add(12, 12.6);
        add(12, 7.4);
        add(12, 11).health = 0;
        ctx.strike(2, all);
        expect(listStruck(attacks)).toEqual([
            [target.id, 5],
            ...near.map(({ id }) => [id, (20 * 0.5) / 4]),
        ]);
    });

    it('strikes only the target when nothing of it jumps', () => {
        const { ctx, target, add, attacks } = hit({}, 'dummy');
        add(12, 11);
        ctx.strike(2, { ...all, jumps: 0 });
        expect(listStruck(attacks)).toEqual([[target.id, 10]]);
    });

    it('shows a strike where it lands, and a smaller one on each that it jumps to', () => {
        const { ctx, hitter, add, events } = hit({}, 'dummy');
        add(12, 11);
        ctx.strike(2, all);
        const by = { type: 'explosion', source: hitter.id, kind: 'hitter', damageType: 'cold' };
        expect(events).toEqual([
            { ...by, position: { x: 12, y: 10 }, radius: 2 },
            { ...by, position: { x: 12, y: 11 }, radius: 0.8 },
        ]);
    });
});
