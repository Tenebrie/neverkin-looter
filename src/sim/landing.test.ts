import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { createGround } from './ground.ts';
import { findLanding } from './landing.ts';
import { createSimulation } from './simulation.ts';
import type { ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const content: Content = {
    room: {
        width: 60,
        height: 60,
        props: [
            { kind: 'barrel', position: { x: 3, y: 0 } },
            { kind: 'barrel', position: { x: 6, y: 10 } },
            { kind: 'house', position: { x: 4, y: 20 } },
            { kind: 'bed', position: { x: 4, y: 28 } },
            { kind: 'bed', position: { x: 6, y: -20 } },
            { kind: 'post', position: { x: 3, y: -10 } },
        ],
    },
    props: {
        barrel: { solid: 0.5 },
        house: { solid: { width: 5, depth: 5 }, isTall: true },
        bed: { solid: { width: 4, depth: 4 } },
        post: { solid: 0.5, isTall: true },
    },
    actors: {
        deer: {
            ...{ team: 'players', radius: 0.6, moveSpeed: 7, acceleration: 45, braking: 80 },
            ...{ maxHealth: 100, skills: [], dodge: 'leap' },
        },
        grunt: {
            ...{ team: 'monsters', radius: 0.5, moveSpeed: 3, acceleration: 40, maxHealth: 100 },
            ...{ skills: [], spreads: true },
        },
    },
    skills: {
        leap: {
            ...{ windup: 0, recovery: 0.42, cooldown: 1, moveFactor: 1, aimBy: 'movement' },
            area: { range: 1, arc: 1 },
            carries: { by: 'leap', distance: 6 },
            execute() {},
        },
    },
};
const ground = createGround(content, { rift: null, plainEntities: [] });
const land = (y: number, heading = 0, x = 0) => findLanding(ground, { x, y }, heading, 6, 0.6);

describe('where a leap comes down', () => {
    it('is as far as it goes, also behind something low', () => {
        expect(land(-25)).toEqual({ x: 6, y: -25 });
        expect(land(0)).toEqual({ x: 6, y: 0 });
    });
    it('is the closest place with room if something is there', () => {
        const { x, y } = land(10);
        expect(y).toBe(10);
        expect(Math.abs(x - 6)).toBeGreaterThan(1.08);
        expect(Math.abs(x - 6)).toBeLessThan(1.5);
    });
    it('is behind something low however wide it is, or before it, whichever is closer', () => {
        // Past its far edge at 6, with room for a body.
        const over = land(28, 0, -0.5);
        expect(over.x).toBeGreaterThanOrEqual(6.6);
        expect(over.x).toBeLessThan(6.9);
        expect(over.y).toBe(28);
        // It would come down on top, from 4 to 8, and closer to the front of it or to the back.
        expect(land(-20, 0, -0.5).x).toBeCloseTo(3.25, 1);
        expect(land(-20, 0, 0.75).x).toBeCloseTo(8.75, 1);
    });
    it('is never behind something tall', () => {
        for (const y of [20, -10]) {
            const { x, y: aside } = land(y);
            // In front of it, or past its side.
            expect(x < 3 || Math.abs(aside - y) > 1).toBe(true);
        }
    });
    it('is never across water, but behind a pillar in a dungeon, and on this side of its walls', () => {
        const decks = [
            { position: { x: 0, y: 0 }, width: 6, depth: 6, surface: 'wood' as const },
            { position: { x: 8, y: 0 }, width: 6, depth: 6, surface: 'wood' as const },
        ];
        const sea = createGround(
            { ...content, room: { width: 60, height: 60, decks } },
            { rift: null, plainEntities: [] },
        );
        expect(findLanding(sea, { x: 0, y: 0 }, 0, 6, 0.6).x).toBeLessThan(3);

        const rows = ['#########', '#..o....#', '#########', '#...#...#', '#########'];
        const dungeon = {
            ...{ origin: { x: 1000, y: 1000 }, cell: 2, rows },
            entrance: { x: 1003, y: 1003 },
        };
        const props = [{ kind: 'barrel', position: { x: 1007, y: 1003 } }];
        const rift = createGround(content, { rift: { dungeon, props }, plainEntities: [] });
        const inRift = (y: number) => findLanding(rift, { x: 1004, y }, 0, 6, 0.6);
        expect(inRift(1003)).toEqual({ x: 1010, y: 1003 });
        expect(inRift(1007).x).toBeLessThan(1008);
    });
    it('is along a wall that is met at an angle, and in front of one that is met head-on', () => {
        const slid = land(0, Math.PI / 4, 28.4 - 0);
        expect(slid.y).toBeGreaterThan(2);
        expect(slid.x).toBeLessThanOrEqual(29.41);
        const stopped = land(0, 0, 28);
        expect(stopped.x).toBeGreaterThan(29);
        expect(Math.abs(stopped.y)).toBeLessThan(0.01);
    });
});

async function leapOver(gruntAt: { x: number; y: number }, heavy = false) {
    const { grunt: usual } = content.actors;
    const grunts = { ...content.actors, grunt: { ...usual!, heavy } };
    const world = createWorld(1);
    const simulation = createSimulation({ ...content, actors: grunts }, world, strictHost);
    const deer = spawnActor(world, content, 'deer', { x: 0, y: 0 });
    const grunt = spawnActor(world, content, 'grunt', gruntAt);
    const input: ActorInput = { move: { x: 1, y: 0 }, aim: { x: 0, y: 9 } };
    await simulation.step(new Map([[deer.id, { ...input, skill: 'dodge' }]]));
    let ticks = 1;
    // Steering doesn't change where it goes.
    const steered = { ...input, move: { x: 0, y: 1 } };
    for (; deer.action && ticks < 60; ticks++) await simulation.step(new Map([[deer.id, steered]]));
    return { deer, grunt, ticks };
}

describe('a leap', () => {
    it('passes over what stands in the way, lands where it said, and goes on at a run', async () => {
        const { deer, ticks } = await leapOver({ x: 20, y: 20 });
        // The tick that ends it is already one of walking on.
        expect(Math.hypot(deer.position.x - 6, deer.position.y)).toBeLessThan(0.25);
        expect(ticks).toBeGreaterThan(20);
        expect(ticks).toBeLessThan(28);
        // Steering elsewhere takes over at once.
        expect(Math.hypot(deer.velocity.x, deer.velocity.y)).toBeLessThan(14.3);
        expect(deer.runOut).toBeUndefined();
    });
    it('runs out its speed smoothly, whether someone stops or goes on', async () => {
        for (const x of [0, 1]) {
            const world = createWorld(1);
            const simulation = createSimulation(content, world, strictHost);
            const deer = spawnActor(world, content, 'deer', { x: -10, y: -27 });
            const begin: ActorInput = { move: { x: 1, y: 0 }, aim: { x: 0, y: 9 } };
            await simulation.step(new Map([[deer.id, { ...begin, skill: 'dodge' }]]));
            const speeds: number[] = [];
            for (let tick = 0; tick < 80; tick++) {
                await simulation.step(new Map([[deer.id, { ...begin, move: { x, y: 0 } }]]));
                speeds.push(deer.velocity.x);
            }
            const landed = speeds.slice(speeds.findIndex((speed) => speed < 14));
            // Never slower by more than an eighth of the leap's speed in a tick, nor faster again.
            for (const [index, speed] of landed.entries()) {
                const before = landed[index - 1] ?? 14.3;
                expect(speed).toBeLessThanOrEqual(before + 1e-6);
                expect(before - speed).toBeLessThan(1.8);
            }
            expect(landed.at(-1)).toBeCloseTo(7 * x);
            expect(deer.runOut).toBeUndefined();
        }
    });
    it('has whoever stands there make room, unless they are heavy', async () => {
        const at = { x: 6.2, y: 0.1 };
        const { grunt } = await leapOver(at);
        expect(Math.hypot(grunt.position.x - 6, grunt.position.y)).toBeGreaterThan(1.09);
        expect((await leapOver(at, true)).grunt.position).toEqual(at);
    });
});
