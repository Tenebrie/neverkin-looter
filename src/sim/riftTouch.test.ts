import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { carveDungeon, isInside } from './dungeon.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput, Vec2 } from './world.ts';
import { createWorld, populateRoom, spawnActor } from './world.ts';

const still = { x: 0, y: 0 };
const gate = { x: 8, y: 0 };
/** Two that overlap hear someone in the same spot. */
const spot = { at: { x: 0, y: 0 }, width: 4, depth: 4 };

const content: Content = {
    room: {
        ...{ width: 40, height: 40 },
        entities: [
            { kind: 'stone', position: { x: 0, y: -6 } },
            { kind: 'low', position: { x: -10, y: 0 } },
            { kind: 'high', position: { x: -9, y: 0 } },
        ],
    },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 10, acceleration: 100, maxHealth: 50 },
            ...{ skills: [], respawnTime: 0.5 },
        },
        boss: {
            ...{ team: 'monsters', title: 'Boss', radius: 1, moveSpeed: 0, acceleration: 1 },
            ...{ maxHealth: 50, skills: [] },
        },
    },
    skills: {},
    entities: {
        stone: { reach: 3, interact: (ctx) => ctx.openRift() },
        gate: { reach: 1, touch: (ctx) => ctx.enterRift() },
        exit: { reach: 1, touch: (ctx) => ctx.goHome() },
        low: { touch: { noticesIn: [spot] } },
        high: { touch: { noticesIn: [spot] } },
    },
    rift: {
        portal: { kind: 'gate', position: gate },
        ...{ arrival: { x: 8, y: 4 }, exit: 'exit', closeDelay: 1 },
        generate(rng) {
            const { dungeon, rooms } = carveDungeon(rng, {
                ...{ cell: 2, path: 6, branches: 3, room: [6, 9], end: 10 },
            });
            const end = rooms.find(({ role }) => role === 'end')?.center ?? still;
            return { dungeon, props: [], monsters: [], boss: { kind: 'boss', position: end } };
        },
    },
};
function setup(positions: Vec2[]) {
    const world = createWorld(1);
    populateRoom(world, content);
    const simulation = createSimulation(content, world, strictHost);
    const heroes = positions.map((position) => spawnActor(world, content, 'hero', position));
    const events: SimEvent[] = [];
    const run = async (ticks: number, inputs: Partial<ActorInput>[] = []) => {
        for (let i = 0; i < ticks; i++)
            events.push(
                ...(await simulation.step(
                    new Map(
                        heroes.map(({ id }, index) => [
                            id,
                            { move: still, aim: { x: 99, y: 0 }, ...inputs[index] },
                        ]),
                    ),
                )),
            );
    };
    const isInRift = ({ position }: Actor) =>
        world.rift !== null && isInside(world.rift.dungeon, position);
    const uses = (kind: string) =>
        events.flatMap((event) =>
            event.type === 'use' && event.kind === kind ? [event.actor] : [],
        );
    return { world, simulation, heroes, run, isInRift, uses, events };
}

it('does not take a player who already stands where the portal appears', async () => {
    const { heroes, run, isInRift, world } = setup([{ x: 0, y: -4 }, gate]);
    await run(5);
    await run(1, [{ interact: true }]);
    await run(5);
    expect(world.rift).not.toBeNull();
    expect(heroes.map(isInRift)).toEqual([false, false]);
});

it('takes several players in and back, once each', async () => {
    const { heroes, run, isInRift, world } = setup([
        { x: 0, y: -4 },
        { x: 6, y: 0 },
        { x: 6, y: 0.2 },
    ]);
    await run(1, [{ interact: true }]);
    const right = { move: { x: 1, y: 0 } };
    await run(20, [{}, right, right]);
    expect(heroes.map(isInRift)).toEqual([false, true, true]);
    const boss = world.actors.find(({ kind }) => kind === 'boss');
    if (!boss) throw new Error('No boss');
    const home = { ...boss.position };
    boss.health = 0;
    await run(5);
    for (const hero of heroes.slice(1)) hero.position = { ...home };
    await run(5);
    expect(heroes.map(isInRift)).toEqual([false, false, false]);
    await run(60);
    expect(heroes.map(isInRift)).toEqual([false, false, false]);
});

it('tells nothing when someone comes back to where they left, inside its reach', async () => {
    const { simulation, world, heroes, run, uses } = setup([{ x: -10, y: 0.5 }]);
    await run(5);
    expect(uses('low')).toHaveLength(1);
    const [hero] = heroes;
    if (!hero) throw new Error('Nobody');
    const absence = simulation.removeActor(hero.id);
    if (!absence) throw new Error('No absence');
    const back = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    simulation.resume(back, absence);
    heroes[0] = back;
    await run(5);
    expect([...uses('low'), ...uses('high')]).toHaveLength(1);
});
