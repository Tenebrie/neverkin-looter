import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { createSimulation } from './simulation.ts';
import type { Actor } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 40 };
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', skills: ['bind', 'charge'], respawnTime: 0.5 },
    },
    skills: {
        bind: {
            windup: 0,
            recovery: 0.1,
            moveFactor: 1,
            area: { range: 9, arc: 7 },
            execute(ctx) {
                const friend = ctx
                    .friends(ctx.user.position, 9)
                    .find(({ id }) => id !== ctx.user.id);
                if (friend) ctx.tie('bond', ctx.user, friend);
            },
        },
        charge: {
            windup: 0,
            recovery: 1,
            moveFactor: 1,
            area: { range: 1, arc: 1 },
            carries: { by: 'dash', speed: () => 15, steering: 'none' },
            execute() {},
        },
    },
    buffs: { bound: {} },
    ties: {
        bond: {
            ...{ seconds: 5, gives: 'bound' },
            theme: { hot: 0, main: 0, deep: 0 },
            vfx: { style: 'ribbon' },
        },
    },
};

const setup = () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const [hero, friend] = [0, 2].map((x) => spawnActor(world, content, 'hero', { x, y: 0 })) as [
        Actor,
        Actor,
    ];
    const use = (skill: number) =>
        simulation.step(new Map([[hero.id, { move: { x: 0, y: 0 }, aim: { x: 0, y: 9 }, skill }]]));
    const wait = async (ticks: number) => {
        for (let i = 0; i < ticks; i++) await simulation.step(new Map());
    };
    const comeBack = (actor: Actor, absence = simulation.removeActor(actor.id)) => {
        if (!absence) throw new Error('Nobody left');
        const back = spawnActor(world, content, actor.kind, { x: 0, y: 0 }, { id: absence.id });
        simulation.resume(back, absence);
        return back;
    };
    return { world, simulation, hero, friend, use, wait, comeBack };
};

it('brings back whoever left their tie without the buff that it gave', async () => {
    const { world, hero, friend, use, wait, comeBack } = setup();
    await use(0);
    expect([hero, friend].map(({ buffs }) => 'bound' in buffs)).toEqual([true, true]);
    const back = comeBack(hero);
    await wait(10);
    expect(world.ties).toEqual([]);
    expect(friend.buffs).toEqual({});
    expect(back.buffs).toEqual({});
});

it('brings back whoever was tied by a friend without the buff, once the tie is gone', async () => {
    const { world, simulation, friend, use, wait, comeBack } = setup();
    await use(0);
    const absence = simulation.removeActor(friend.id);
    await wait(3);
    expect(world.ties).toEqual([]);
    const back = comeBack(friend, absence);
    await wait(10);
    expect(back.buffs).toEqual({});
});

it.each(['dash', 'drag'] as const)('leaves nothing of a %s to whoever dies in it', async (how) => {
    const { simulation, hero, use, wait } = setup();
    if (how === 'dash') await use(1);
    else hero.drag = { velocity: { x: 9, y: 0 }, ticksLeft: 60 };
    await wait(3);
    expect(Math.hypot(hero.velocity.x, hero.velocity.y)).toBeGreaterThan(5);
    expect(simulation.interventions.kill(hero, hero)).toBe(true);
    const { x, y } = hero.position;
    await wait(5);
    expect(hero.position).toEqual({ x, y });
    await wait(40);
    expect(hero.health).toBe(40);
    expect([hero.position, hero.velocity]).toEqual([
        { x: 0, y: 0 },
        { x: 0, y: 0 },
    ]);
    expect(hero).not.toHaveProperty('drag');
    expect(hero.action).toBeNull();
});
