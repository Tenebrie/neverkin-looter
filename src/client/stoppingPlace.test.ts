import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import { controlActor } from '../sim/control.ts';
import { createGround } from '../sim/ground.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { findStoppingPlace } from './stoppingPlace.ts';

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        walker: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 7, maxHealth: 1, skills: ['dash'] },
            ...{ acceleration: 45, braking: 80 },
        },
    },
    skills: {
        dash: {
            ...{ windup: 0, recovery: 0.3, moveFactor: 1, area: { range: 1, arc: 1 } },
            carries: { by: 'dash', speed: () => 12, steering: 'none' },
            execute() {},
        },
    },
};
const ground = createGround(content, { rift: null, plainEntities: [] });
const go = (actor: Actor, ticks: number, x: number, skill?: number) => {
    const input = {
        move: { x, y: 0 },
        aim: { x: 99, y: 0 },
        ...(skill !== undefined && { skill }),
    };
    for (let tick = 0; tick < ticks; tick++) controlActor(actor, input, content, ground, () => {});
};
const spawn = (at: Vec2 = { x: 0, y: 0 }) => spawnActor(createWorld(), content, 'walker', at);

it('is where they come to rest, one tick after they let go', () => {
    const walker = spawn();
    go(walker, 30, 1);
    const before = structuredClone(walker);
    const place = findStoppingPlace(content, walker, ground);
    expect(walker).toEqual(before);
    go(walker, 1, 1);
    go(walker, 30, 0);
    expect(place.x).toBeCloseTo(walker.position.x, 5);
    expect(place.x - before.position.x).toBeGreaterThan(0.2);
});

it('is at the end of a dash that they are in', () => {
    const dasher = spawn();
    go(dasher, 3, 0, 0);
    const place = findStoppingPlace(content, dasher, ground);
    go(dasher, 60, 0);
    expect(dasher.position.x).toBeGreaterThan(2);
    expect(place.x).toBeCloseTo(dasher.position.x, 1);
});

it('is in front of a wall, and where they stand already', () => {
    const walker = spawn();
    go(walker, 300, 1);
    expect(findStoppingPlace(content, walker, ground).x).toBeCloseTo(walker.position.x, 5);
    expect(findStoppingPlace(content, spawn({ x: 3, y: 4 }), ground)).toEqual({ x: 3, y: 4 });
});
