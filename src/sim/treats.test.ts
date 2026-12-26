import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { chase } from './ai.ts';
import type { ActorDef, Content } from './content.ts';
import { removeEntities, spawnEntity } from './entities.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { Actor } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, moveSpeed: 6, acceleration: 1000, maxHealth: 100 };
const rat: ActorDef = { ...body, team: 'monsters', skills: ['bite'], think: chase };
/** Rats want the cake once they have lost more than half of their health. It gives back 20. */
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', skills: [] },
        rat,
        king: { ...rat, title: 'King of the rats' },
    },
    skills: {
        bite: { windup: 0.1, recovery: 1, moveFactor: 0, area: { range: 1, arc: 1 }, execute() {} },
    },
    entities: {
        cake: {
            reach: 0.5,
            treat: {
                seconds: 5,
                draws: ({ healthLeft, isTitled }) => healthLeft < 0.5 && !isTitled,
                take: (ctx) => ctx.heal(0.2),
            },
        },
    },
};

function setup() {
    const world = createWorld(1);
    world.auction = 'off';
    const simulation = createSimulation(content, world, strictHost);
    const events: SimEvent[] = [];
    const spawn = (kind: string, x: number, y: number, health = 100): Actor =>
        Object.assign(spawnActor(world, content, kind, { x, y }), { health });
    const run = async (seconds: number) => {
        for (let tick = 0; tick < seconds * 60; tick++)
            events.push(...(await simulation.step(new Map())));
    };
    const isGone = () => world.plainEntities.length === 0;
    spawnEntity(world, { kind: 'cake', position: { x: 0, y: 0 } });
    return { world, spawn, run, isGone, events };
}

describe('something for whoever gets there first', () => {
    it('goes to a player who walks over it, who needs none of it', async () => {
        const { spawn, run, isGone, events } = setup();
        const hero = spawn('hero', 0.4, 0);
        await run(1 / 60);
        expect(isGone()).toBe(true);
        expect(hero.health).toBe(100);
        expect(events).toContainEqual(expect.objectContaining({ type: 'use', actor: hero.id }));
    });

    it('draws only the closest one who wants it, away from the fight', async () => {
        const { spawn, run, isGone } = setup();
        spawn('hero', 12, 0);
        const near = spawn('rat', 5, 0, 40);
        const far = spawn('rat', 6, 1, 40);
        const healthy = spawn('rat', 3, 0);
        await run(0.3);
        expect(near.position.x).toBeLessThan(5);
        expect(far.position.x).toBeGreaterThan(6);
        expect(healthy.position.x).toBeGreaterThan(3);
        await run(1);
        expect(isGone()).toBe(true);
        expect([near.health, far.health]).toEqual([60, 40]);
    });

    it.each([
        ['is well', 100, 'rat', false],
        ['has a title', 40, 'king', false],
        ['wants it', 40, 'rat', true],
    ])('asks whether someone %s', async (_name, health, kind, isTaken) => {
        const { spawn, run, isGone } = setup();
        // On the other side of it, so that they pass it only if they stop for it.
        spawn('hero', 2, 14);
        spawn(kind, 2, 0, health);
        await run(0.6);
        expect(isGone()).toBe(isTaken);
    });

    it('goes to the player if both are there in the same tick, and only once', async () => {
        const { spawn, run, isGone, events } = setup();
        const thief = spawn('rat', 0.1, 0, 40);
        const hero = spawn('hero', 0.9, 0, 50);
        const other = spawn('hero', -0.95, 0, 50);
        await run(1 / 60);
        expect(isGone()).toBe(true);
        expect([thief.health, hero.health, other.health]).toEqual([40, 70, 50]);
        expect(events.filter(({ type }) => type === 'use')).toHaveLength(1);
    });

    it('is gone after a while, also if it was there before', async () => {
        const { run, isGone } = setup();
        await run(4.9);
        expect(isGone()).toBe(false);
        await run(0.2);
        expect(isGone()).toBe(true);
    });

    it('sends them back to the fight once it is gone', async () => {
        const { world, spawn, run } = setup();
        spawn('hero', 12, 0);
        const one = spawn('rat', 5, 0, 40);
        await run(0.2);
        removeEntities(world, () => true);
        const { x } = one.position;
        await run(0.3);
        expect(one.position.x).toBeGreaterThan(x);
    });
});
