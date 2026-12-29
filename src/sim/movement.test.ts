import { getWalkPace } from './actorStats.ts';
import { describe, expect, it } from 'vitest';
import { TICK_RATE } from './config.ts';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import type { Ground } from './ground.ts';
import { createGround } from './ground.ts';
import { dragActor, spreadActors } from './movement.ts';
import { createSimulation } from './simulation.ts';
import type { ActorInput, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const content: Content = {
    room: { width: 20, height: 10 },
    actors: {
        runner: {
            team: 'players',
            radius: 1,
            moveSpeed: 6,
            acceleration: 60,
            maxHealth: 1,
            skills: [],
            body: {
                slots: [
                    {
                        name: 'feet',
                        label: 'Feet',
                        takes: 'feet',
                        at: { x: 0, y: 0 },
                        size: { width: 2, height: 2 },
                    },
                ],
                size: { width: 2, height: 2 },
            },
        },
        pebble: {
            team: 'monsters',
            radius: 0.45,
            moveSpeed: 4,
            acceleration: 40,
            maxHealth: 1,
            skills: [],
            spreads: true,
        },
        shover: {
            team: 'players',
            radius: 1,
            moveSpeed: 6,
            acceleration: 60,
            maxHealth: 1,
            skills: [],
            spreads: true,
        },
    },
    skills: {
        aim: {
            ...{ windup: 1, recovery: 1, moveFactor: 0.5, area: { range: 1, arc: 1 } },
            execute() {},
        },
    },
    items: {
        boots: {
            name: 'Boots',
            icon: '',
            wornOn: 'feet',
            shape: ['#'],
            stats: { movementSpeed: 0.5 },
        },
        dancingShoes: {
            name: 'Dancing Shoes',
            icon: '',
            wornOn: 'feet',
            shape: ['#'],
            stats: { castSlowReduced: 0.1 },
        },
    },
};

const origin: Vec2 = { x: 0, y: 0 };

function setup(position = origin) {
    const world = createWorld();
    const simulation = createSimulation(content, world, strictHost);
    const actor = spawnActor(world, content, 'runner', position);
    const run = async (ticks: number, move: Vec2, aim: Vec2 = { x: 100, y: 0 }) => {
        const inputs = new Map<number, ActorInput>([[actor.id, { move, aim }]]);
        for (let i = 0; i < ticks; i++) await simulation.step(inputs);
    };
    return { world, simulation, actor, run };
}

const speedOf = (velocity: Vec2) => Math.hypot(velocity.x, velocity.y);

describe('movement', () => {
    it('accelerates to its move speed and holds it', async () => {
        const { actor, run } = setup();
        await run(1, { x: 1, y: 0 });
        expect(speedOf(actor.velocity)).toBeLessThan(6);
        await run(10, { x: 1, y: 0 });
        expect(speedOf(actor.velocity)).toBeCloseTo(6);
    });

    it('gets going and stops as quickly as it is told, and brakes while it turns around', async () => {
        const { world, actor, run } = setup();
        world.handling = { acceleration: 30, braking: 120 };
        await run(6, { x: 1, y: 0 });
        expect(actor.velocity.x).toBeCloseTo(3);
        await run(6, { x: 1, y: 0 });
        expect(actor.velocity.x).toBeCloseTo(6);
        await run(2, { x: -1, y: 0 });
        expect(actor.velocity.x).toBeCloseTo(2);
        await run(1, origin);
        expect(actor.velocity).toEqual(origin);
        world.handling = {};
        await run(3, { x: 1, y: 0 });
        expect(actor.velocity.x).toBeCloseTo(3);
    });

    it('is no faster diagonally', async () => {
        const { actor, run } = setup();
        await run(20, { x: 1, y: 1 });
        expect(speedOf(actor.velocity)).toBeCloseTo(6);
    });

    it('moves slower for a partial input, such as an analogue stick', async () => {
        const { actor, run } = setup();
        await run(20, { x: 0.5, y: 0 });
        expect(speedOf(actor.velocity)).toBeCloseTo(3);
    });

    it('knows how fast it can walk at any moment', async () => {
        const { world, actor, run } = setup();
        expect(getWalkPace(content, actor, 'now')).toBe(1);
        actor.inventory = { bag: [], worn: { feet: { id: world.nextId++, kind: 'boots' } } };
        actor.action = { skill: 'aim', elapsed: 0, executed: false, aim: origin };
        await run(20, { x: 1, y: 0 });
        expect(getWalkPace(content, actor, 'now')).toBeCloseTo(0.75);
        expect(speedOf(actor.velocity)).toBeCloseTo(4.5);
    });

    it('walks as fast during attacks with weapons as the world says', () => {
        const { actor } = setup();
        const { aim } = content.skills;
        const armed = {
            ...content,
            skills: { aim, cut: { ...aim!, attack: 'light' }, chop: { ...aim!, attack: 'heavy' } },
        } as Content;
        const getPace = (skill: string) => {
            actor.action = { skill, elapsed: 0, executed: false, aim: origin };
            return getWalkPace(armed, actor, 'now', { attackPace: { light: 0.8 } });
        };
        expect(getPace('cut')).toBeCloseTo(0.8);
        expect(getPace('chop')).toBeCloseTo(0.5);
        expect(getPace('aim')).toBeCloseTo(0.5);
    });

    it('moves faster with move speed', async () => {
        const { world, actor, run } = setup();
        actor.inventory = { bag: [], worn: { feet: { id: world.nextId++, kind: 'boots' } } };
        await run(20, { x: 1, y: 0 });
        expect(speedOf(actor.velocity)).toBeCloseTo(9);
    });

    it('is slowed by skills, and less by what takes a share of that away', async () => {
        const { world, actor, run } = setup();
        const use = async () => {
            actor.action = { skill: 'aim', elapsed: 0, executed: false, aim: origin };
            await run(20, { x: 1, y: 0 });
            return speedOf(actor.velocity);
        };
        expect(await use()).toBeCloseTo(6 * 0.5);
        const shoes = { id: world.nextId++, kind: 'dancingShoes' };
        actor.inventory = { bag: [], worn: { feet: shoes } };
        expect(await use()).toBeCloseTo(6 * 0.55);
    });

    it('comes to a full stop when input ends', async () => {
        const { actor, run } = setup();
        await run(20, { x: 1, y: 0 });
        await run(TICK_RATE / 4, origin);
        expect(actor.velocity).toEqual(origin);
    });

    it('stays inside the room and slides along walls', async () => {
        const { actor, run } = setup();
        await run(60, { x: 1, y: 1 });
        expect(actor.position.y).toBe(4);
        const { x } = actor.position;
        await run(10, { x: 1, y: 1 });
        expect(actor.position.y).toBe(4);
        expect(actor.position.x).toBeGreaterThan(x);
        await run(300, { x: 1, y: 1 });
        expect(actor.position).toEqual({ x: 9, y: 4 });
    });

    it('faces the aim point regardless of movement direction', async () => {
        const { actor, run } = setup();
        await run(5, { x: 1, y: 0 }, { x: actor.position.x, y: -1000 });
        expect(actor.facing).toBeCloseTo(-Math.PI / 2, 2);
    });

    it('keeps its facing when aiming at itself', async () => {
        const { actor, run } = setup();
        await run(1, origin, { x: -5, y: 0 });
        const { facing } = actor;
        await run(1, origin, origin);
        expect(actor.facing).toBe(facing);
    });

    it('moves several actors independently', async () => {
        const { world, actor, run } = setup();
        const other = spawnActor(world, content, 'runner', { x: -3, y: 2 });
        await run(20, { x: 1, y: 0 });
        expect(actor.position.x).toBeGreaterThan(1);
        expect(other.position).toEqual({ x: -3, y: 2 });
    });

    it('continues identically from a serialised world', async () => {
        const { world, simulation, actor, run } = setup();
        await run(7, { x: 1, y: -1 });
        const copy = JSON.parse(JSON.stringify(world)) as typeof world;
        const inputs = new Map([[actor.id, { move: { x: -1, y: 0.3 }, aim: { x: 2, y: 3 } }]]);
        const resumed = createSimulation(content, copy, strictHost);
        for (let i = 0; i < 30; i++) {
            await simulation.step(inputs);
            await resumed.step(inputs);
        }
        expect(copy).toEqual(world);
    });
});

describe('walls', () => {
    // A wall one cell thick, from x = 1006 to 1008, between two rooms.
    const dungeon = {
        origin: { x: 1000, y: 1000 },
        cell: 2,
        rows: ['#########', '#..#....#', '#..#....#', '#########'],
        entrance: { x: 1003, y: 1003 },
    };
    const ground = createGround(content, { rift: { dungeon, props: [] }, plainEntities: [] });
    const wallFace = 1006;

    it('stop a fast push, which leaves the pushed on the open side', () => {
        const world = createWorld();
        const pebble = spawnActor(world, content, 'pebble', { x: 1004, y: 1003 });
        const def = content.actors.pebble;
        if (!def) throw new Error('No pebble');
        // Much further than its radius every tick, and far past the wall.
        pebble.drag = { velocity: { x: 90, y: 0 }, ticksLeft: 10 };
        while (pebble.drag) dragActor(pebble, pebble.drag, def, ground);
        expect(pebble.position.x).toBeCloseTo(wallFace - 0.45, 5);
        expect(pebble.position.y).toBeCloseTo(1003, 5);
    });

    it('keep those crowded against them on the open side', () => {
        const world = createWorld();
        const pebble = spawnActor(world, content, 'pebble', { x: wallFace - 0.45, y: 1003 });
        // Someone large pressed right up to it, as when charging into it.
        const big = spawnActor(world, content, 'shover', { x: wallFace - 0.5, y: 1003 });
        spreadActors(world, content, ground);
        expect(pebble.position.x).toBeLessThanOrEqual(wallFace - 0.45 + 1e-9);
        expect(big.position.x).toBeLessThan(pebble.position.x);
    });
});

describe('a move that is no number', () => {
    /** Open ground that counts how often it is asked, and stops a runaway loop instead of hanging. */
    function createCountingGround(): Ground & { calls: number } {
        const ground = {
            calls: 0,
            confine() {
                ground.calls++;
                if (ground.calls > 10_000) throw new Error('confine called more than 10 000 times');
            },
            isTown: () => true,
            isTouching: () => false,
            isOpen: () => true,
            stopsLeaps: () => false,
            isWalled: () => false,
            findStop: (_: Vec2, to: Vec2) => to,
            sees: () => true,
            findSpot: (position: Vec2) => position,
            route: () => undefined,
        };
        return ground;
    }

    it('stops the body where it is, rather than going on forever', () => {
        const world = createWorld();
        const pebble = spawnActor(world, content, 'pebble', { x: 1, y: 2 });
        const def = content.actors.pebble;
        if (!def) throw new Error('No pebble');
        // As a push by 2 in no time would be: 2 / 0 and 0 / 0.
        pebble.drag = { velocity: { x: Infinity, y: NaN }, ticksLeft: 1 };
        const ground = createCountingGround();
        expect(() => dragActor(pebble, pebble.drag!, def, ground)).not.toThrow();
        expect(pebble.position).toEqual({ x: 1, y: 2 });
        expect(pebble.velocity).toEqual({ x: 0, y: 0 });
    });

    it('looks at the walls a limited number of times, however far it goes', () => {
        const world = createWorld();
        const pebble = spawnActor(world, content, 'pebble', { x: 0, y: 0 });
        const def = content.actors.pebble;
        if (!def) throw new Error('No pebble');
        pebble.drag = { velocity: { x: 1e12, y: 0 }, ticksLeft: 1 };
        const ground = createCountingGround();
        dragActor(pebble, pebble.drag, def, ground);
        expect(ground.calls).toBeLessThanOrEqual(256);
    });
});
