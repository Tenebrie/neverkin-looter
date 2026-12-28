import { setImmediate } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { SkillContext } from './abilities.ts';
import { TICKS_PER_BEAT } from './beat.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, acceleration: 1000, maxHealth: 100, moveSpeed: 0 };
const monster: ActorDef = { ...body, team: 'monsters', skills: [] };
const basics = {
    windup: 1 / TICK_RATE,
    recovery: 1000,
    moveFactor: 0,
    area: { range: 3, arc: Math.PI * 2 },
};

/** A world with a hero at the centre, whose only skill does this. */
function setup(
    execute: SkillDef['execute'],
    skill: Partial<SkillDef> = {},
    host = strictHost,
    others: Record<string, ActorDef> = {},
) {
    const content: Content = {
        room: { width: 60, height: 60 },
        actors: {
            hero: { ...body, team: 'players', skills: ['test'], respawnTime: 1 },
            dummy: monster,
            ...others,
        },
        skills: { test: { ...basics, execute, ...skill } },
    };
    const world = createWorld(1);
    const simulation = createSimulation(content, world, host);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const add = (x: number, kind = 'dummy') => spawnActor(world, content, kind, { x, y: 0 });
    const attack: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 100, y: 0 }, skill: 0 };
    const events: { tick: number; event: SimEvent }[] = [];
    const run = async (ticks: number, between?: () => Promise<unknown>) => {
        for (let i = 0; i < ticks; i++) {
            for (const event of await simulation.step(new Map([[hero.id, attack]]))) {
                events.push({ tick: world.tick, event });
            }
            await between?.();
        }
    };
    const hits = () =>
        events.flatMap(({ tick, event }) =>
            event.type === 'hit' ? [{ tick, target: event.target, amount: event.amount }] : [],
        );
    return { simulation, world, hero, add, run, hits, events };
}

async function leech(ctx: SkillContext, target: Actor) {
    const hit = await ctx.damage(target, 8);
    if (!hit.landed) return;
    ctx.heal(ctx.user, hit.amount / 2);
    await ctx.wait(1);
    await ctx.explode(target.position, 3, 20);
}

const leechBomb = async (ctx: SkillContext) => {
    await Promise.all(ctx.targets().map((target) => leech(ctx, target)));
};

/** Jumps to the nearest target it hasn't hit yet, getting weaker each time. */
const chainLightning = async (ctx: SkillContext) => {
    const struck = new Set<number>();
    for (let amount = 16; amount >= 1; amount /= 2) {
        const target = ctx.targets().find(({ id }) => !struck.has(id));
        if (!target) return;
        struck.add(target.id);
        await ctx.damage(target, amount, { direct: true });
        await ctx.wait(0.1);
    }
};

/** Bounces along a line, with a larger explosion at every landing. */
const jumpingGrenade = async (ctx: SkillContext) => {
    const spot = { x: 4, y: 0 };
    for (let size = 1; size <= 3; size++) {
        ctx.explode(spot, size, size * 10);
        await ctx.wait(1);
        spot.x += 8;
    }
};

it('meets everyone on the way since it last looked, in order, and nobody beside or beyond it', async () => {
    const seen: number[][] = [];
    const { world, add, run } = setup((ctx) => {
        const look = (x: number, from?: { x: number; y: number }) =>
            seen.push(ctx.opponents({ x, y: 0 }, 1, from && { from }).map(({ id }) => id));
        look(20, { x: 2, y: 0 });
        look(2, { x: 20, y: 0 });
        look(20);
        look(5, { x: 5, y: 0 });
    });
    const [far, near, behind, beyond] = [add(18), add(5), add(-1), add(22)].map(({ id }) => id);
    add(10).position.y = 1.6;
    const grazed = add(12);
    grazed.position.y = 1.4;
    await run(1);
    expect(seen).toEqual([[near, grazed.id, far], [far, grazed.id, near], [], [near]]);
    expect(world.actors.map(({ id }) => id)).toEqual(expect.arrayContaining([behind, beyond]));
});

it('meets those on the way in the order that it touches them, however large they are', async () => {
    const seen: string[][] = [];
    const large = { ...monster, radius: 2 };
    const { add, run } = setup(
        (ctx) => {
            const from = { x: 0, y: 0 };
            seen.push(ctx.opponents({ x: 8, y: 0 }, 0.2, { from }).map(({ kind }) => kind));
        },
        {},
        strictHost,
        { large },
    );
    // It grazes the large one at 4.3, and the other at 4.6.
    Object.assign(add(5, 'large').position, { y: 2.1 });
    Object.assign(add(5.1).position, { y: -0.5 });
    await run(1);
    expect(seen).toEqual([['large', 'dummy']]);
});

describe('abilities', () => {
    it('act over time, on several targets at once', async () => {
        const { hero, add, run, hits } = setup(leechBomb);
        hero.health = 50;
        const [a, b] = [add(1), add(2)];
        await run(1);
        expect([a.health, b.health]).toEqual([92, 92]);
        expect(hero.health).toBe(58);
        await run(59);
        expect(hits()).toHaveLength(2);
        await run(1);
        // Both bombs go off together, and each catches both targets.
        expect([a.health, b.health]).toEqual([52, 52]);
    });

    it('can loop and keep their own variables', async () => {
        const { add, run, hits } = setup(chainLightning);
        const targets = [add(1), add(1.5), add(2)];
        await run(60);
        expect(hits()).toEqual([
            { tick: 1, target: targets[0]?.id, amount: 16 },
            { tick: 7, target: targets[1]?.id, amount: 8 },
            { tick: 13, target: targets[2]?.id, amount: 4 },
        ]);
    });

    it('can jump from place to place, growing each time', async () => {
        const { add, run, hits, events } = setup(jumpingGrenade);
        // One at every landing, and one that only the largest explosion reaches.
        const targets = [add(4), add(12), add(20), add(23)];
        await run(TICK_RATE * 4);
        expect(hits()).toEqual([
            { tick: 1, target: targets[0]?.id, amount: 10 },
            { tick: 61, target: targets[1]?.id, amount: 20 },
            { tick: 121, target: targets[2]?.id, amount: 30 },
            { tick: 121, target: targets[3]?.id, amount: 30 },
        ]);
        const explosions = events.flatMap(({ event }) =>
            event.type === 'explosion' ? [[event.position.x, event.radius]] : [],
        );
        expect(explosions).toEqual([
            [4, 1],
            [12, 2],
            [20, 3],
        ]);
    });

    it('know where they were aimed when they began', async () => {
        const { simulation, hero } = setup(
            (ctx) => {
                ctx.explode(ctx.aim, 1, 1);
            },
            { windup: 10 / TICK_RATE },
        );
        const seen: SimEvent[] = [];
        for (let i = 0; i < 12; i++) {
            // The mouse keeps moving during the wind-up.
            const input = { move: { x: 0, y: 0 }, aim: { x: 5 + i, y: 3 }, skill: 0 };
            seen.push(...(await simulation.step(new Map([[hero.id, input]]))));
        }
        expect(seen.find(({ type }) => type === 'explosion')).toMatchObject({
            position: { x: 5, y: 3 },
        });
    });

    it('can warn before they strike, following a target', async () => {
        const { add, run, events } = setup(async (ctx) => {
            const [target] = ctx.targets();
            if (!target) return;
            await ctx.telegraph(target, 2, 0.5);
            ctx.explode(target.position, 2, 5);
        });
        const dummy = add(1);
        await run(40);
        const shown = events.filter(({ event }) => event.type !== 'skill' && event.type !== 'hit');
        expect(shown).toMatchObject([
            { tick: 1, event: { type: 'telegraph', follow: dummy.id, radius: 2, seconds: 0.5 } },
            { tick: 31, event: { type: 'explosion', radius: 2 } },
        ]);
    });

    it('do not lose time to rounding when waiting repeatedly', async () => {
        const { add, run, hits } = setup(async (ctx) => {
            // Each wait is one and a half ticks.
            for (let i = 0; i < 40; i++) await ctx.wait(0.025);
            for (const target of ctx.targets()) await ctx.damage(target, 1);
        });
        add(1);
        await run(70);
        expect(hits().map(({ tick }) => tick)).toEqual([61]);
    });

    it('stop when their user leaves the game', async () => {
        const { simulation, hero, add, run, hits } = setup(leechBomb);
        add(1);
        await run(30);
        const before = hits().length;
        simulation.removeActor(hero.id);
        await run(120);
        expect(hits()).toHaveLength(before);
    });

    it('stop on death in the middle of their own code', async () => {
        const { hero, add, run, events } = setup(async (ctx) => {
            await ctx.damage(ctx.user, 1000, { direct: true });
            for (const target of ctx.targets()) ctx.damage(target, 5);
            await ctx.wait(0.1);
            for (const target of ctx.targets()) ctx.damage(target, 5);
        });
        const dummy = add(1);
        await run(40);
        expect(events.some(({ event }) => event.type === 'death')).toBe(true);
        expect(events.filter(({ event }) => event.type === 'cancel')).toHaveLength(1);
        expect(hero.health).toBe(0);
        expect(dummy.health).toBe(100);
    });

    it('can outlive their user', async () => {
        const { simulation, hero, add, run } = setup(leechBomb, { outlivesUser: true });
        const dummy = add(1);
        await run(30);
        simulation.removeActor(hero.id);
        await run(60);
        expect(dummy.health).toBe(72);
    });

    it('play out the same whether the server keeps up or has to catch up', async () => {
        const play = async (between?: () => Promise<unknown>) => {
            const { add, run, events, world } = setup(async (ctx) => {
                await Promise.all([leechBomb(ctx), chainLightning(ctx)]);
            });
            for (const x of [1, 1.5, 2, 2.5]) add(x);
            await run(150, between);
            return { events, world };
        };
        const catchingUp = await play();
        const keepingUp = await play(() => setImmediate());
        expect(catchingUp.events.length).toBeGreaterThan(10);
        expect(catchingUp).toEqual(keepingUp);
    });

    it('are stopped and reported when they await something from outside', async () => {
        const errors: unknown[] = [];
        const host = { ...strictHost, onError: (error: unknown) => errors.push(error) };
        const outside = async (ctx: SkillContext) => {
            await setImmediate();
            await setImmediate();
            for (const target of ctx.targets()) ctx.damage(target, 5);
        };
        const { add, run } = setup(outside, {}, host);
        const dummy = add(1);
        await run(10, () => setImmediate());
        expect(String(errors[0])).toContain('outside');
        expect(dummy.health).toBe(100);
    });
});

describe('timing', () => {
    /** Counts attacks in 100 seconds. */
    const attacksWith = async (seconds: number) => {
        const { add, run, hits } = setup(
            (ctx) => {
                for (const target of ctx.targets()) ctx.damage(target, 0.001);
            },
            { windup: seconds / 4, recovery: (seconds * 3) / 4 },
        );
        add(1);
        await run(TICK_RATE * 100);
        return hits().length;
    };

    it('makes every bit of attack speed count', async () => {
        // 19.2 ticks per attack, and then 1%, 2% and 3% faster.
        const counts = [];
        for (const bonus of [1, 1.01, 1.02, 1.03]) counts.push(await attacksWith(0.32 / bonus));
        expect(counts).toEqual([313, 316, 319, 322]);
    });

    it('refuses overlapping steps', async () => {
        const { simulation } = setup(() => {});
        const first = simulation.step(new Map());
        await expect(simulation.step(new Map())).rejects.toThrow(
            'before the previous one finished',
        );
        await first;
    });
});

describe('fighting to a beat', () => {
    it('goes on when the next group of beats begins, never the one that begins right now', async () => {
        const seen: number[] = [];
        const { world, run } = setup(async (ctx) => {
            await ctx.waitForBeat();
            seen.push(world.tick);
            await ctx.waitForBeat(4);
            seen.push(world.tick);
            await ctx.waitForBeat(4);
            seen.push(world.tick);
        });
        await run(TICKS_PER_BEAT * 9);
        expect(seen).toEqual([1, 4, 8].map((beats) => beats * TICKS_PER_BEAT));
    });

    it('can fill only a part of a circle, and warns of just that', async () => {
        const slice = { facing: 0, arc: Math.PI / 2 };
        const { add, run, hits, events } = setup(async (ctx) => {
            await ctx.telegraph({ x: 0, y: 0 }, 8, 0.1, { slice });
            ctx.explode({ x: 0, y: 0 }, 8, 10, { slice });
        });
        const [ahead] = [add(5), add(-5)];
        await run(10);
        expect(hits().map(({ target }) => target)).toEqual([ahead?.id]);
        const shown = events.flatMap(({ event }) => ('slice' in event ? [event.slice] : []));
        expect(shown).toEqual([slice, slice]);
    });
});

it('rolls anew for each of several skills that are set off in one tick', async () => {
    const criticals: boolean[] = [];
    const cast: SkillDef = {
        ...basics,
        execute(ctx) {
            for (const target of ctx.targets()) ctx.damage(target, 1);
        },
    };
    const content: Content = {
        room: { width: 60, height: 60 },
        actors: {
            hero: { ...body, team: 'players', skills: [], stats: { criticalChance: 0.5 } },
            dummy: { ...monster, maxHealth: 1e6 },
        },
        skills: { cast },
        buffs: {
            // Both at once, on the same tick.
            twice: {
                react: {
                    pulse(ctx) {
                        for (let i = 0; i < 2; i++) ctx.cast('cast', ctx.self.id);
                    },
                },
            },
        },
    };
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    spawnActor(world, content, 'hero', { x: 0, y: 0 }, { buffs: { twice: 1 } });
    spawnActor(world, content, 'dummy', { x: 1, y: 0 });
    for (let tick = 0; tick < 10 * TICK_RATE; tick++)
        for (const event of await simulation.step(new Map()))
            if (event.type === 'hit') criticals.push(event.critical === true);
    expect(criticals).toHaveLength(2 * 4 * 10);
    const pairs = criticals.flatMap((one, i) => (i % 2 === 0 ? [[one, criticals[i + 1]]] : []));
    const differing = pairs.filter(([one, other]) => one !== other).length;
    expect(differing).toBeGreaterThan(8);
    expect(differing).toBeLessThan(32);
});
