import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content, DamageTypeDef } from '../sim/api.ts';
import { TICK_RATE } from '../sim/config.ts';
import type { SimEvent } from '../sim/events.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor, ActorInput } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import type { StaticNumbers } from './ailments.ts';
import { defineStatic } from './ailments.ts';

// Static and Shock in a fight, with numbers of their own: 5 + 2 × 10 attack damage is 25 a hit, so
// the fourth hit zaps and shocks, and every fourth from then on strikes.

const numbers: StaticNumbers = {
    charge: { base: 5, attack: 2 },
    titledRate: 0.5,
    zap: 0.25,
    strike: { spell: 2, jumps: 0.4, radius: 2, radiusPerPower: 0.1, maxRadius: 4 },
    fresh: 3,
    drain: 50,
    shockSeconds: 4,
};
const { charge, buffs } = defineStatic(numbers);

const body = { radius: 0.5, acceleration: 1000, maxHealth: 1000, moveSpeed: 6 };
const player: ActorDef = { ...body, team: 'players', skills: ['spark', 'roll'], dodge: 'roll' };
const monster: ActorDef = { ...body, team: 'monsters', skills: ['spark'] };
const theme = { hot: 0, main: 0, deep: 0 };
const plain = (name: string): DamageTypeDef => ({ name, theme });

const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        // Only primes: no spell power to strike with.
        // More on the one that is struck, and more on the others.
        rod: { ...player, stats: { attackDamage: 10, spellPower: 10, strikeOnTarget: 0.5 } },
        cord: { ...player, stats: { attackDamage: 10, spellPower: 10, strikeNearby: 0.5 } },
        primer: { ...player, stats: { attackDamage: 10 } },
        caster: { ...player, stats: { attackDamage: 10, spellPower: 10 } },
        dummy: monster,
        boss: { ...monster, title: 'The Big One' },
        storm: { ...monster, stats: { attackDamage: 10, spellPower: 10 } },
    },
    skills: {
        spark: {
            windup: 0,
            recovery: 1 / TICK_RATE,
            moveFactor: 1,
            area: { range: 1.5, arc: Math.PI * 2 },
            damageType: 'static',
            // A plain hit, with a strength of 1.
            scales: { damage: 'attack' },
            values: { damage: 1 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, ctx.values['damage'] ?? 0);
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
    buffs,
    damageTypes: {
        physical: plain('Physical'),
        kinetic: plain('Kinetic'),
        fire: plain('Fire'),
        cold: plain('Cold'),
        static: { ...plain('Static'), onHit: charge, ailment: 'staticBuildUp' },
        nature: plain('Nature'),
        force: plain('Force'),
        spirit: plain('Spirit'),
        life: { ...plain('Life'), heals: 0 },
    },
};

const still = { x: 0, y: 0 };
const spark: ActorInput = { move: still, aim: { x: 100, y: 0 }, skill: 0 };
const roll: ActorInput = { move: { x: 1, y: 0 }, aim: { x: 100, y: 0 }, skill: 1 };

function setup() {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const add = (kind: string, x: number, y = 0) => spawnActor(world, content, kind, { x, y });
    const events: SimEvent[] = [];
    const run = async (ticks: number, inputs = new Map<number, ActorInput>()) => {
        for (let i = 0; i < ticks; i++) events.push(...(await simulation.step(inputs)));
    };
    /** One spark from each, one after the other. */
    const sparkBy = async (...users: Actor[]) => {
        for (const user of users) {
            await run(1, new Map([[user.id, spark]]));
            await run(1);
        }
    };
    const strikes = () =>
        events.filter((event) => event.type === 'hit' && event.cause === 'strike');
    /** Those on someone who was shocked already. */
    const fullStrikes = () => strikes().slice(1);
    return { world, add, run, sparkBy, events, strikes, fullStrikes };
}

const stacksOf = (actor: Actor, buff: string) => actor.buffs[buff]?.stacks ?? 0;

describe('static in a fight', () => {
    it('zaps and shocks on the fourth hit, then strikes on every fourth', async () => {
        const { add, sparkBy, strikes, fullStrikes } = setup();
        const caster = add('caster', 0);
        const target = add('dummy', 1);
        await sparkBy(caster, caster, caster);
        expect(stacksOf(target, 'staticBuildUp')).toBe(75);
        await sparkBy(caster);
        expect(stacksOf(target, 'shocked')).toBe(1);
        // A quarter of 200% of 10 spell power, and later all of it.
        expect(strikes()).toEqual([
            expect.objectContaining({ source: caster.id, target: target.id, amount: 5 }),
        ]);
        await sparkBy(caster);
        // No faster than before.
        expect(stacksOf(target, 'staticBuildUp')).toBe(25);
        await sparkBy(caster, caster, caster);
        expect(fullStrikes()).toEqual([
            expect.objectContaining({ source: caster.id, target: target.id, amount: 20 }),
        ]);
        expect(stacksOf(target, 'staticBuildUp')).toBe(0);
        expect(stacksOf(target, 'shocked')).toBe(1);
    });

    it('is shared: one player primes, and whoever fills it strikes and has the credit', async () => {
        const { add, sparkBy, strikes, events } = setup();
        const primer = add('primer', 0);
        const caster = add('caster', 2);
        const target = add('dummy', 1);
        await sparkBy(primer, primer, primer, primer, primer, primer);
        expect(stacksOf(target, 'shocked')).toBe(1);
        expect(stacksOf(target, 'staticBuildUp')).toBe(50);
        // The strike finishes it off, half as strong as if the caster had filled all of it.
        target.health = 21;
        await sparkBy(caster, caster);
        expect(strikes()).toEqual([
            expect.objectContaining({ source: caster.id, target: target.id, amount: 10 }),
        ]);
        expect(events).toContainEqual(expect.objectContaining({ type: 'death', actor: target.id }));
        expect(events).toContainEqual(
            expect.objectContaining({ type: 'explosion', source: caster.id, damageType: 'static' }),
        );
    });

    it('strikes nothing when whoever fills it has no spell power', async () => {
        const { add, sparkBy, strikes } = setup();
        const primer = add('primer', 0);
        const target = add('dummy', 1);
        await sparkBy(...Array.from({ length: 8 }, () => primer));
        expect(stacksOf(target, 'staticBuildUp')).toBe(0);
        expect(stacksOf(target, 'shocked')).toBe(1);
        expect(strikes()).toEqual([]);
    });

    it('builds up half as fast on bosses', async () => {
        const { add, sparkBy } = setup();
        const caster = add('caster', 0);
        const target = add('boss', 1);
        await sparkBy(caster, caster, caster, caster);
        // 12.5 a hit, rounded.
        expect(stacksOf(target, 'staticBuildUp')).toBe(52);
        expect(stacksOf(target, 'shocked')).toBe(0);
    });

    it('drains 3 s after the last static hit, over 2 s', async () => {
        const { add, run, sparkBy } = setup();
        const caster = add('caster', 0);
        const target = add('dummy', 1);
        await sparkBy(caster, caster, caster);
        await run(Math.round(2.9 * TICK_RATE));
        expect(stacksOf(target, 'staticBuildUp')).toBe(75);
        await run(Math.round(1 * TICK_RATE));
        expect(stacksOf(target, 'staticBuildUp')).toBeGreaterThan(0);
        expect(stacksOf(target, 'staticBuildUp')).toBeLessThan(75);
        await run(Math.round(1.2 * TICK_RATE));
        expect(stacksOf(target, 'staticBuildUp')).toBe(0);
    });

    it('zaps only the target, however close the others are', async () => {
        const { add, sparkBy, strikes } = setup();
        const caster = add('caster', 0);
        const target = add('dummy', 1);
        add('dummy', 1, 2.1);
        await sparkBy(caster, caster, caster, caster);
        expect(strikes()).toEqual([expect.objectContaining({ target: target.id, amount: 5 })]);
    });

    it('stays shocked for as long as static hits keep coming, however slowly it fills', async () => {
        const { add, run, sparkBy, strikes } = setup();
        const caster = add('caster', 0);
        const target = add('boss', 1);
        await sparkBy(...Array.from({ length: 8 }, () => caster));
        expect(stacksOf(target, 'shocked')).toBe(1);
        // Longer than it lasts on its own, in all.
        for (let hit = 0; hit < 3; hit++) {
            await run(2.5 * TICK_RATE);
            await sparkBy(caster);
            expect(stacksOf(target, 'shocked')).toBe(1);
        }
        await sparkBy(caster, caster, caster, caster, caster);
        expect(strikes().map((one) => one.type === 'hit' && one.amount)).toEqual([5, 20]);
        await run(4.1 * TICK_RATE);
        expect(stacksOf(target, 'shocked')).toBe(0);
    });

    it('strikes the neighbours within its reach, and reaches further with more spell power', async () => {
        const { add, sparkBy, fullStrikes } = setup();
        const caster = add('caster', 0);
        const target = add('dummy', 1);
        // 2 m and 0.1 for each of 10 spell power, to the edge of their bodies.
        const near = add('dummy', 1, 3.4);
        const far = add('dummy', 1, 3.6);
        await sparkBy(...Array.from({ length: 8 }, () => caster));
        const struck = fullStrikes().map((hit) => (hit.type === 'hit' ? hit.target : 0));
        expect(struck.sort()).toEqual([target.id, near.id].sort());
        expect(far.health).toBe(1000);
        expect(caster.health).toBe(1000);
    });
});

describe('what lightning deals', () => {
    // All of it is 200% of 10 spell power, of which 40% jumps.
    it.each([
        ['caster', 0, [20]],
        ['caster', 1, [12, 8]],
        ['caster', 4, [12, 2, 2, 2, 2]],
        ['rod', 0, [30]],
        ['rod', 1, [18, 8]],
        ['cord', 0, [20]],
        ['cord', 2, [12, 6, 6]],
    ])(
        'is as much to a crowd as to one, for a %s with %i others near',
        async (kind, count, all) => {
            const { add, sparkBy, fullStrikes } = setup();
            const user = add(kind, 0);
            const target = add('dummy', 1);
            // Out of reach of the sparks, but not of the lightning.
            for (let at = 0; at < count; at++) add('dummy', 0.4 + at * 0.4, 3);
            await sparkBy(...Array.from({ length: 8 }, () => user));
            const amountTo = (isTarget: boolean) =>
                fullStrikes().flatMap((hit) =>
                    hit.type === 'hit' && (hit.target === target.id) === isTarget
                        ? [hit.amount]
                        : [],
                );
            const taken = [...amountTo(true), ...amountTo(false)];
            expect(taken).toHaveLength(all.length);
            for (const [at, amount] of all.entries()) expect(taken[at]).toBeCloseTo(amount);
        },
    );
});

it('gives everyone their part of what their stats add to lightning, whoever comes last', async () => {
    for (const isLast of [true, false]) {
        const { add, sparkBy, fullStrikes } = setup();
        const [caster, rod] = [add('caster', 0), add('rod', 2)];
        const target = add('dummy', 1);
        await sparkBy(caster, caster, caster, caster);
        // Each fills half: half of 20, and half of 30.
        await sparkBy(...(isLast ? [caster, caster, rod, rod] : [rod, rod, caster, caster]));
        expect(fullStrikes()).toEqual([expect.objectContaining({ target: target.id, amount: 25 })]);
    }
});

describe('static on players', () => {
    it('strikes friends near the shocked too', async () => {
        const { add, sparkBy, strikes } = setup();
        const storm = add('storm', 0);
        const shocked = add('primer', 1);
        const friend = add('caster', 1, 2);
        shocked.buffs = {
            shocked: { stacks: 1, ticksLeft: 4 * TICK_RATE, source: storm.id },
            staticBuildUp: { stacks: 80, ticksLeft: 5 * TICK_RATE, source: storm.id },
        };
        await sparkBy(storm);
        const struck = strikes().map((hit) => (hit.type === 'hit' ? hit.target : 0));
        expect(struck.sort()).toEqual([shocked.id, friend.id].sort());
        expect(storm.health).toBe(1000);
    });

    it('sheds the buildup with a dodge, but stays shocked', async () => {
        const { add, run } = setup();
        const dodger = add('primer', 0);
        dodger.buffs = {
            shocked: { stacks: 1, ticksLeft: 4 * TICK_RATE, source: 0 },
            staticBuildUp: { stacks: 60, ticksLeft: 5 * TICK_RATE, source: 0 },
        };
        await run(3, new Map([[dodger.id, roll]]));
        expect(dodger.buffs.staticBuildUp).toBeUndefined();
        expect(dodger.buffs.shocked).toBeDefined();
    });
});
