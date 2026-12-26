import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { chase, keepDistance, surround, wakeMonsters } from './ai.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { createGround } from './ground.ts';
import { findLanding } from './landing.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const base = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 1000 };
const quick = { windup: 0, recovery: 0.6, moveFactor: 0 };

/** Hits whoever is in its area at once. */
const strike = (range: number): SkillDef => ({
    ...{ ...quick, area: { range, arc: Math.PI * 2 } },
    execute(ctx) {
        for (const target of ctx.targets({ by: 'body', damage: 10 })) void ctx.damage(target, 10);
    },
});

const monster = (skill: string, more: Partial<ActorDef>): ActorDef => ({
    ...{ ...base, team: 'monsters', skills: [skill], wakeDistance: 6 },
    ...more,
});

const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...base, team: 'players', skills: ['swing', 'arrow'], dodge: 'leap' },
        dummy: { ...base, team: 'monsters', skills: [] },
        biter: monster('bite', { think: chase }),
        reacher: monster('sweep', { think: chase }),
        flanker: monster('bite', { think: surround(0.8) }),
        charger: monster('charge', { think: chase }),
        archer: monster('arrow', { think: keepDistance(2) }),
    },
    skills: {
        bite: strike(1.2),
        swing: strike(4),
        sweep: strike(6),
        arrow: {
            ...{ ...quick, area: { range: 8, arc: 1 } },
            async execute(ctx) {
                const { x, y } = ctx.user.position;
                const away = Math.hypot(ctx.aim.x - x, ctx.aim.y - y) || 1;
                const step = { x: (ctx.aim.x - x) / away / 2, y: (ctx.aim.y - y) / away / 2 };
                let from = { x, y };
                for (let flown = 1; flown <= 16; flown++) {
                    const at = { x: x + step.x * flown, y: y + step.y * flown };
                    const hits = { by: 'projectile', damage: 10, pierces: false } as const;
                    const [target] = ctx.opponents(at, 0.3, { from, hits });
                    if (target) return void ctx.damage(target, 10, { direct: true });
                    from = at;
                    await ctx.wait(0.02);
                }
            },
        },
        charge: {
            ...{ ...quick, area: { range: 8, arc: 1 } },
            carries: { by: 'dash', speed: () => 10, steering: 'none' },
            execute() {},
        },
        leap: {
            ...{ windup: 0, recovery: 0.42, cooldown: 1, moveFactor: 1, aimBy: 'movement' },
            ...{ area: { range: 1, arc: 1 }, carries: { by: 'leap', distance: 6 } },
            execute() {},
        },
    },
};

/** A pool across the way, around which one can walk along the bottom. */
const POOL = [
    '############',
    '#...~~~....#',
    '#...~~~....#',
    '#...~,~....#',
    '#...~~~....#',
    '#..........#',
    '############',
];
const WALL = POOL.map((row) => row.replace(/[~,]/g, '#'));
const at = (x: number, y: number): Vec2 => ({ x: 1000 + x, y: 1000 + y });
const [WEST, EAST] = [at(3.2, 2.5), at(8.2, 2.5)];

function setUp(rows: readonly string[] = POOL) {
    const world = createWorld(1);
    const dungeon = { origin: at(0, 0), cell: 1, rows, entrance: at(1.5, 1.5) };
    world.rift = { openedAt: 0, dungeon, props: [] };
    const simulation = createSimulation(content, world, strictHost);
    const events: SimEvent[] = [];
    const add = (kind: string, position: Vec2) => spawnActor(world, content, kind, { ...position });
    const run = async (
        seconds: number,
        user?: Actor,
        {
            move = { x: 0, y: 0 },
            aim = EAST,
            skill,
        }: { move?: Vec2; aim?: Vec2; skill?: number } = {},
    ) => {
        for (let tick = 0; tick < seconds * 60; tick++) {
            const input = { move, aim, ...(tick === 0 && skill !== undefined && { skill }) };
            events.push(...(await simulation.step(new Map(user ? [[user.id, input]] : []))));
        }
    };
    const countHits = (target: Actor) =>
        events.filter((event) => event.type === 'hit' && event.target === target.id).length;
    return { world, ground: createGround(content, world), add, run, countHits };
}

describe('water', () => {
    it('stops everyone who walks into it', async () => {
        const { add, run } = setUp();
        const hero = add('hero', WEST);
        await run(2, hero, { move: { x: 1, y: 0 } });
        expect(hero.position.x).toBeGreaterThan(1003.3);
        expect(hero.position.x).toBeLessThanOrEqual(1003.51);
    });

    it('is nothing to leap over, however short the way', () => {
        const { ground } = setUp(['#######', '#..~..#', '#..~..#', '#######']);
        const { x } = findLanding(ground, at(2.4, 1.6), 0, 3, 0.5);
        expect(x).toBeLessThan(1003);
        const open = setUp(['#######', '#.....#', '#.....#', '#######']);
        expect(findLanding(open.ground, at(2.4, 1.6), 0, 3, 0.5).x).toBeGreaterThan(1005);
    });

    it('stops neither shots nor blows, which a wall does', async () => {
        for (const skill of [0, 1])
            for (const [rows, hits] of [
                [POOL, 1],
                [WALL, 0],
            ] as const) {
                const { add, run, countHits } = setUp(rows);
                const hero = add('hero', at(3.4, 2.5));
                const target = add('dummy', at(7.5, 2.5));
                await run(0.5, hero, { aim: target.position, skill });
                expect(countHits(target)).toBe(hits);
            }
    });

    it('has a way around it, and a line across', () => {
        const { ground } = setUp();
        const route = ground.route(WEST, EAST, 0.5);
        expect(route?.direct).toBe(false);
        expect(route?.distance).toBeGreaterThan(7);
        expect(route?.overWater?.distance).toBeCloseTo(5);
        expect(setUp(WALL).ground.route(WEST, EAST, 0.5)?.overWater).toBeUndefined();
        // Past the corner of the wall around it, nobody sees anyone.
        expect(ground.route(at(1.5, 5.5), at(8.5, 5.5), 0.4)?.direct).toBe(true);
    });
});

describe('monsters on the other side of water', () => {
    it('notice whoever they see across it, but nobody behind a wall', () => {
        for (const [rows, isAwake] of [
            [POOL, true],
            [WALL, false],
        ] as const) {
            const { world, ground, add } = setUp(rows);
            add('hero', WEST);
            const rat = add('biter', EAST);
            rat.asleep = true;
            wakeMonsters(world, content, ground);
            expect(!rat.asleep).toBe(isAwake);
        }
    });

    it.each(['biter', 'flanker', 'charger'])(
        'walk around it to get at someone: %s',
        async (kind) => {
            const { add, run } = setUp();
            const hero = add('hero', WEST);
            const rat = add(kind, EAST);
            let least = Infinity;
            for (let tick = 0; tick < 240; tick++) {
                await run(1 / 60);
                const { x, y } = rat.position;
                least = Math.min(least, Math.hypot(x - hero.position.x, y - hero.position.y));
            }
            expect(least).toBeLessThan(2.5);
        },
    );

    it('attack across it with what reaches that far, and stay there', async () => {
        for (const [kind, from] of [
            ['reacher', at(7.5, 2.5)],
            ['archer', EAST],
        ] as const) {
            const { add, run, countHits } = setUp();
            const hero = add('hero', at(3.4, 2.5));
            const rat = add(kind, from);
            await run(1);
            expect(countHits(hero)).toBeGreaterThan(0);
            expect(rat.position.x).toBeGreaterThan(1007);
        }
    });
});
