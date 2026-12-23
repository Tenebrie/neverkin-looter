import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { chase } from './ai.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content } from './content.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { ActorInput, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, acceleration: 1000, maxHealth: 30 };
const hero: ActorDef = {
    ...body,
    team: 'players',
    moveSpeed: 6,
    skills: ['swing'],
    respawnTime: 1,
};
const monster: ActorDef = { ...body, team: 'monsters', moveSpeed: 3, skills: [] };

// Timings are whole ticks: a wind-up of 6 and a recovery of 12.
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero,
        dummy: monster,
        crowd: { ...monster, spreads: true, think: chase },
        biter: { ...monster, skills: ['swing'], think: chase },
    },
    skills: {
        swing: {
            windup: 6 / TICK_RATE,
            recovery: 12 / TICK_RATE,
            moveFactor: 0.5,
            area: { range: 2, arc: Math.PI / 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
    },
};

const still: Vec2 = { x: 0, y: 0 };
const right: Vec2 = { x: 100, y: 0 };
const attack: ActorInput = { move: still, aim: right, skill: 0 };
const wait: ActorInput = { move: still, aim: right };

function setup(heroAt: Vec2 = still) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const player = spawnActor(world, content, 'hero', heroAt);
    const add = (kind: string, x: number, y: number) => spawnActor(world, content, kind, { x, y });
    const run = async (ticks: number, input: ActorInput = wait) => {
        const events: SimEvent[] = [];
        for (let i = 0; i < ticks; i++) {
            events.push(...(await simulation.step(new Map([[player.id, input]]))));
        }
        return events;
    };
    return { world, player, add, run };
}

describe('attacking', () => {
    it('hits findOpponents in front, but not behind, out of range or on the same team', async () => {
        const { add, run } = setup();
        const front = add('dummy', 1.5, 0);
        const alsoFront = add('dummy', 1.5, 1);
        const behind = add('dummy', -1.5, 0);
        const far = add('dummy', 4, 0);
        const ally = add('hero', 1.5, -0.5);
        await run(6, attack);
        expect([front, alsoFront, behind, far, ally].map(({ health }) => health)).toEqual([
            20, 20, 30, 30, 30,
        ]);
    });

    it('counts touching the edge of a body as a hit', async () => {
        const { add, run } = setup();
        const grazed = add('dummy', 2.4, 0);
        const missed = add('dummy', 0, 2.6);
        await run(6, attack);
        expect(grazed.health).toBe(20);
        expect(missed.health).toBe(30);
    });

    it('lands when the wind-up ends, and repeats only after recovery', async () => {
        const { add, run } = setup();
        const target = add('dummy', 1.5, 0);
        await run(5, attack);
        expect(target.health).toBe(30);
        await run(1, attack);
        expect(target.health).toBe(20);
        await run(17, attack);
        expect(target.health).toBe(20);
        await run(1, attack);
        expect(target.health).toBe(10);
    });

    it('finishes after a single click', async () => {
        const { add, run } = setup();
        const target = add('dummy', 1.5, 0);
        await run(1, attack);
        await run(60);
        expect(target.health).toBe(20);
    });

    it('cannot turn during the wind-up, but can during recovery', async () => {
        const { player, run } = setup();
        await run(1, attack);
        await run(5, { move: still, aim: { x: 0, y: 100 } });
        expect(player.facing).toBeCloseTo(0);
        await run(1, { move: still, aim: { x: 0, y: 100 } });
        expect(player.facing).toBeCloseTo(Math.PI / 2);
    });

    it('slows movement while attacking', async () => {
        const { player, run } = setup();
        await run(3, { ...attack, move: { x: 1, y: 0 } });
        expect(player.velocity.x).toBeCloseTo(3);
    });
});

describe('monsters', () => {
    it('approach and hurt a player who stands still', async () => {
        const { player, add, run } = setup();
        add('biter', 8, 0);
        await run(TICK_RATE * 4);
        expect(player.health).toBeLessThan(30);
    });

    it('do nothing on contact alone', async () => {
        const { player, add, run } = setup();
        const toucher = add('crowd', 3, 0);
        await run(TICK_RATE * 3);
        expect(Math.abs(toucher.position.x - player.position.x)).toBeLessThan(1);
        expect(player.health).toBe(30);
    });

    it('miss a player who leaves during the wind-up', async () => {
        const { player, add, run } = setup();
        const biter = add('biter', 1.5, 0);
        await run(1);
        expect(biter.action).not.toBeNull();
        // Far enough away that only this one attack could have landed.
        player.position = { x: -10, y: 0 };
        await run(10);
        expect(player.health).toBe(30);
    });

    it('spread out instead of stacking', async () => {
        const { add, run } = setup();
        const a = add('crowd', 10, 0);
        const b = add('crowd', 10, 0);
        await run(10);
        const distance = Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
        expect(distance).toBeGreaterThan(0.95);
    });
});

describe('death', () => {
    it('removes monsters and reports it once', async () => {
        const { world, add, run } = setup();
        const target = add('dummy', 1.5, 0);
        const events = await run(TICK_RATE * 2, attack);
        expect(world.actors).not.toContain(target);
        expect(events.filter(({ type }) => type === 'death')).toHaveLength(1);
        expect(events.filter(({ type }) => type === 'hit')).toHaveLength(3);
    });

    it('brings players back at the centre with full health', async () => {
        const { world, player, add, run } = setup({ x: 5, y: 5 });
        add('biter', 6, 5);
        player.health = 10;
        await run(6);
        expect(player.health).toBe(0);
        world.actors = [player];
        await run(TICK_RATE - 1, { ...attack, move: { x: 1, y: 0 } });
        expect(player.health).toBe(0);
        expect(player.position).toEqual({ x: 5, y: 5 });
        await run(1);
        expect(player.health).toBe(30);
        expect(player.position).toEqual(still);
    });
});

it('brings players back with a full barrier and whole resistances', async () => {
    const { player, add, run } = setup();
    player.barrier = { left: 0, since: 0 };
    player.ablation = { cold: { lost: 15, since: 0 } };
    player.health = 5;
    add('biter', 1, 0);
    while (player.health > 0) await run(1);
    await run(TICK_RATE);
    expect(player.health).toBeGreaterThan(0);
    expect(player.barrier).toBeUndefined();
    expect(player.ablation).toBeUndefined();
});

describe('spawner', () => {
    const withSpawner: Content = {
        ...content,
        spawner: { kind: 'dummy', interval: 0.5, limit: 4, minDistance: 8 },
    };
    const spawnAll = async (seed: number) => {
        const world = createWorld(seed);
        const simulation = createSimulation(withSpawner, world, strictHost);
        const player = spawnActor(world, withSpawner, 'hero', { x: 19, y: 0 });
        const counts: number[] = [];
        for (let i = 0; i < TICK_RATE * 5; i++) {
            await simulation.step(new Map());
            counts.push(world.actors.length - 1);
        }
        return { player, counts, monsters: world.actors.filter(({ kind }) => kind === 'dummy') };
    };

    it('adds monsters at its interval, up to its limit', async () => {
        const { counts } = await spawnAll(3);
        expect(counts[0]).toBe(1);
        expect(counts[29]).toBe(1);
        expect(counts[30]).toBe(2);
        expect(counts.at(-1)).toBe(4);
    });

    it('keeps its distance from players', async () => {
        for (let seed = 0; seed < 50; seed++) {
            const { player, monsters } = await spawnAll(seed);
            for (const { position } of monsters) {
                const distance = Math.hypot(
                    position.x - player.position.x,
                    position.y - player.position.y,
                );
                expect(distance).toBeGreaterThanOrEqual(8);
            }
        }
    });

    it('repeats exactly for the same seed', async () => {
        expect((await spawnAll(9)).monsters).toEqual((await spawnAll(9)).monsters);
    });
});
