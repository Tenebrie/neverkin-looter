import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { chase, flank, inBursts, surround, takeCareFirst, wakeMonsters, weave } from './ai.ts';
import { createGround } from './ground.ts';
import type { ActorDef, Content } from './content.ts';
import { createSimulation } from './simulation.ts';
import type { Actor } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const still = { x: 0, y: 0 };
const body: ActorDef = {
    team: 'monsters',
    radius: 0.3,
    moveSpeed: 5,
    acceleration: 1000,
    maxHealth: 10,
    skills: ['bite'],
};

const content: Content = {
    room: { width: 80, height: 80 },
    actors: {
        hero: { ...body, team: 'players', radius: 0.5, moveSpeed: 8, skills: [] },
        chaser: { ...body, think: chase },
        flanker: { ...body, think: surround(0.8) },
        weaver: { ...body, think: weave(chase, 1, 1.5) },
        dasher: { ...body, think: inBursts(chase, [0.5, 0.5], [0.5, 0.5]) },
    },
    skills: {
        bite: {
            windup: 0.2,
            recovery: 0.2,
            moveFactor: 0,
            area: { range: 1, arc: Math.PI / 2 },
            execute() {},
        },
    },
};

function setup() {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const run = async (seconds: number) => {
        for (let i = 0; i < Math.round(seconds * 60); i++)
            await simulation.step(new Map([[hero.id, { move: still, aim: { x: 1, y: 0 } }]]));
    };
    return { world, hero, run };
}

/** The angles that a pack ends up at, seen from where it went, in radians from the straight way. */
async function arriveFrom(kind: string): Promise<number[]> {
    const { world, hero, run } = setup();
    // A clump of eight, far to the east.
    const pack = Array.from({ length: 8 }, (_, index) =>
        spawnActor(world, content, kind, { x: 14 + (index % 4) * 0.7, y: (index >> 2) * 0.7 }),
    );
    const arrived = new Map<Actor, number>();
    for (let tick = 0; tick < 600 && arrived.size < pack.length; tick++) {
        await run(1 / 60);
        for (const rat of pack) {
            const { x, y } = rat.position;
            if (!arrived.has(rat) && Math.hypot(x - hero.position.x, y - hero.position.y) < 2.5)
                arrived.set(rat, Math.atan2(y, x));
        }
    }
    expect(arrived.size).toBe(pack.length);
    return [...arrived.values()];
}

it('weaves from one side to the other on its way, and arrives', async () => {
    const { world, hero, run } = setup();
    const dancer = spawnActor(world, content, 'weaver', { x: 16, y: 0 });
    const beside: number[] = [];
    for (let tick = 0; tick < 420; tick++) {
        await run(1 / 60);
        beside.push(dancer.velocity.y);
    }
    expect(Math.max(...beside)).toBeGreaterThan(2);
    expect(Math.min(...beside)).toBeLessThan(-2);
    const { x, y } = dancer.position;
    expect(Math.hypot(x - hero.position.x, y - hero.position.y)).toBeLessThan(1.3);
});

it('brings a pack at someone from several sides, rather than in a line', async () => {
    const spread = (angles: number[]) => Math.max(...angles) - Math.min(...angles);
    const chasers = await arriveFrom('chaser');
    const flankers = await arriveFrom('flanker');
    expect(spread(chasers)).toBeLessThan(0.8);
    expect(spread(flankers)).toBeGreaterThan(Math.PI * 0.75);
    // Some from either side.
    expect(flankers.some((angle) => angle > 0.6)).toBe(true);
    expect(flankers.some((angle) => angle < -0.6)).toBe(true);
});

it('moves in bursts, and stands still between them', async () => {
    const { world, run } = setup();
    const dasher = spawnActor(world, content, 'dasher', { x: 30, y: 0 });
    let stood = 0;
    let moved = 0;
    for (let tick = 0; tick < 180; tick++) {
        const before = dasher.position.x;
        await run(1 / 60);
        if (dasher.position.x < before - 0.04) moved++;
        else if (dasher.position.x === before) stood++;
    }
    // Half a second of each, over three seconds, give or take its speeding up and slowing down.
    expect(moved).toBeGreaterThan(70);
    expect(stood).toBeGreaterThan(70);
});

it('does nothing else between bursts, so that they are windows', () => {
    const world = createWorld(1);
    const actor = spawnActor(world, content, 'chaser', { x: 5, y: 0 });
    const eager = () => ({ move: { x: -1, y: 0 }, aim: { x: 0, y: 0 }, skill: 0 });
    const think = inBursts(eager, [0.5, 0.5], [0.25, 0.25]);
    const ground = createGround(content, world);
    const inputs = Array.from({ length: 90 }, () => {
        world.tick++;
        return think(world, content, actor, ground);
    });
    const going = inputs.filter((input) => input?.move.x === -1 && input.skill === 0);
    const resting = inputs.filter((input) => input?.move.x === 0 && input.skill === undefined);
    expect([going.length, resting.length]).toEqual([60, 30]);
    // Still looking where it was going.
    expect(resting.every((input) => input?.aim.x === 0)).toBe(true);
});

it('comes from the side of whoever looks at it, rather than from the front', async () => {
    const world = createWorld(1);
    world.auction = 'off';
    const actors = { ...content.actors, sneak: { ...body, think: flank } };
    const simulation = createSimulation({ ...content, actors }, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const sneak = spawnActor(world, { ...content, actors }, 'sneak', { x: 10, y: 0.5 });
    const looksAtIt = new Map([[hero.id, { move: still, aim: { x: 20, y: 0 } }]]);
    for (let tick = 0; tick < 300 && !sneak.action; tick++) await simulation.step(looksAtIt);
    expect(sneak.action).not.toBeNull();
    const { x, y } = sneak.position;
    expect(Math.abs(Math.atan2(y, x))).toBeGreaterThan(0.7);
});

it('takes care of others also while it waits for its turn to attack', () => {
    const world = createWorld(1);
    const skills = { ...content.skills, help: { ...content.skills['bite']!, cooldown: 5 } };
    const think = takeCareFirst('help', chase);
    const helper: ActorDef = { ...body, skills: ['bite', 'help'], think };
    const known = { ...content, skills, actors: { ...content.actors, helper } };
    spawnActor(world, known, 'hero', { x: 9, y: 0 });
    const one = spawnActor(world, known, 'helper', { x: 0, y: 0 });
    const decide = () => think(world, known, one, createGround(known, world), 'waiting');
    expect(decide()?.skill).toBe(1);
    one.cooldowns['help'] = 99;
    expect(decide()?.skill).toBeUndefined();
});

it('wakes only those who have an opponent close by, whichever sides sleep next to each other', () => {
    const world = createWorld(1);
    const actors = { ...content.actors, guest: { ...body, team: 'players' as const } };
    const known: Content = { ...content, actors };
    const add = (kind: string, x: number) =>
        Object.assign(spawnActor(world, known, kind, { x, y: 0 }), { asleep: true });
    const [near, far] = [add('chaser', -30), add('chaser', 30)];
    const [guest, lonely] = [add('guest', -28), add('guest', 0)];
    expect(wakeMonsters(world, known, createGround(known, world))).toEqual([near, guest]);
    expect([far.asleep, lonely.asleep]).toEqual([true, true]);
});
