import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { chase } from './ai.ts';
import type { Content } from './content.ts';
import type { DungeonOptions } from './dungeon.ts';
import { carveDungeon, isInside, isOpen } from './dungeon.ts';
import { createGround } from './ground.ts';
import type { Rift } from './rift.ts';
import {
    getDifficulty,
    getNextRiftLevel,
    getOpenRiftLevel,
    getRiftBase,
    getRiftChoice,
    getSpecialDifficulty,
} from './rift.ts';
import { createRng } from './rng.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput, Vec2 } from './world.ts';
import { createWorld, populateRoom, spawnActor } from './world.ts';

const still = { x: 0, y: 0 };
const ahead = { x: 5000, y: 0 };
const body = { acceleration: 100, maxHealth: 50 };
const options: DungeonOptions = { cell: 2, path: 6, branches: 3, room: [6, 9], end: 10 };
const stone = { x: 0, y: -6 };
const gate = { x: 8, y: 0 };
const arrival = { x: 8, y: 4 };

const content: Content = {
    room: { width: 30, height: 30, entities: [{ kind: 'stone', position: stone }] },
    actors: {
        hero: {
            ...body,
            team: 'players',
            radius: 0.5,
            moveSpeed: 10,
            skills: ['hit'],
            recall: 'home',
            respawnTime: 0.5,
        },
        mob: {
            ...body,
            team: 'monsters',
            radius: 0.5,
            moveSpeed: 5,
            skills: ['hit'],
            think: chase,
        },
        boss: {
            ...body,
            team: 'monsters',
            title: 'The Boss',
            radius: 1,
            moveSpeed: 0,
            skills: [],
            wakeDistance: 3,
        },
    },
    skills: {
        hit: {
            windup: 0.1,
            recovery: 0.3,
            moveFactor: 0,
            area: { range: 1.5, arc: Math.PI },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 5);
            },
        },
        home: {
            windup: 1,
            recovery: 0.1,
            moveFactor: 1,
            area: { range: 1, arc: Math.PI * 2 },
            interruptible: true,
            execute: (ctx) => ctx.goHome(),
        },
    },
    entities: {
        stone: {
            solid: 1,
            reach: 3,
            interact(ctx) {
                if (!ctx.rift) ctx.openRift(ctx.choice);
                else if (ctx.rift.closesAt === undefined) ctx.closeRift();
                else ctx.keepRift();
            },
        },
        gate: { reach: 1, touch: (ctx) => ctx.enterRift() },
        exit: { reach: 1, touch: (ctx) => ctx.goHome() },
    },
    rift: {
        portal: { kind: 'gate', position: gate },
        arrival,
        exit: 'exit',
        closeDelay: 2,
        generate(rng) {
            const { dungeon, rooms } = carveDungeon(rng, options);
            const middle = rooms.find(({ role }) => role === 'path')?.center ?? still;
            const end = rooms.find(({ role }) => role === 'end')?.center ?? still;
            return {
                dungeon,
                props: [],
                monsters: [{ kind: 'mob', position: middle }],
                boss: { kind: 'boss', position: end },
            };
        },
    },
};

function setup(seed = 1, played = content) {
    const world = createWorld(seed);
    populateRoom(world, played);
    const simulation = createSimulation(played, world, strictHost);
    const hero = spawnActor(world, played, 'hero', { x: 0, y: -3.5 });
    const run = async (seconds: number, input: Partial<ActorInput> = {}, actor = hero) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            await simulation.step(new Map([[actor.id, { move: still, aim: ahead, ...input }]]));
        }
    };
    const use = () => run(1 / 60, { interact: true });
    const put = (actor: Actor, position: Vec2) => {
        actor.position = { ...position };
    };
    const enter = async (actor = hero) => {
        put(actor, { x: gate.x - 2, y: gate.y });
        await run(0.3, { move: { x: 1, y: 0 } }, actor);
    };
    const isInRift = (actor = hero) =>
        world.rift !== null && isInside(world.rift.dungeon, actor.position);
    const find = (kind: string) => {
        const actor = world.actors.find((other) => other.kind === kind);
        if (!actor) throw new Error(`No ${kind}`);
        return actor;
    };
    return { world, simulation, hero, run, use, put, enter, isInRift, find };
}

describe('a generated dungeon', () => {
    it.each(['round', 'hall'] as const)('can have %s rooms that can be walked through', (shape) => {
        for (let seed = 0; seed < 40; seed++) {
            const { dungeon, rooms } = carveDungeon(createRng(seed), {
                ...options,
                rooms: [{ rolled: shape, weight: 1 }],
            });
            const shaped = rooms.filter(({ from }) => from === shape);
            expect(shaped.length).toBe(rooms.length - 2);
            if (shape === 'hall') for (const { pillars } of shaped) expect(pillars).toHaveLength(8);
            const ground = createGround(content, {
                rift: { dungeon, props: [] },
                plainEntities: [],
            });
            // Also by someone large, and only straight through the middle.
            for (const { center, width, height } of shaped) {
                for (const [x, y] of [
                    [width / 2 - 2, 0],
                    [0, height / 2 - 2],
                ] as const) {
                    const from = { x: center.x - x, y: center.y - y };
                    const to = { x: center.x + x, y: center.y + y };
                    expect(ground.route(from, to, 1.3)?.direct).toBe(true);
                }
            }
        }
    });

    it.each(Array.from({ length: 60 }, (_, seed) => seed))(
        'can be walked through completely (seed %i)',
        (seed) => {
            const { dungeon, rooms } = carveDungeon(createRng(seed), options);
            expect(rooms.filter(({ role }) => role === 'start')).toHaveLength(1);
            expect(rooms.filter(({ role }) => role === 'end')).toHaveLength(1);
            expect(rooms.length).toBeGreaterThanOrEqual(options.path + 1);
            expect(new Set(dungeon.rows.map(({ length }) => length)).size).toBe(1);

            // Flood the floor from the entrance.
            const at = ({ x, y }: Vec2) =>
                [
                    Math.floor((x - dungeon.origin.x) / dungeon.cell),
                    Math.floor((y - dungeon.origin.y) / dungeon.cell),
                ] as const;
            const reached = new Set<string>();
            const edge = [at(dungeon.entrance)];
            for (let cell = edge.pop(); cell; cell = edge.pop()) {
                const [x, y] = cell;
                if (reached.has(`${x},${y}`) || dungeon.rows[y]?.[x] !== '.') continue;
                reached.add(`${x},${y}`);
                edge.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
            }
            const floor = dungeon.rows.join('').split('.').length - 1;
            expect(reached.size).toBe(floor);
            for (const { center } of rooms) expect(reached.has(at(center).join())).toBe(true);
            // Nothing leads out.
            const [first = '', last = ''] = [dungeon.rows[0], dungeon.rows.at(-1)];
            expect(`${first}${last}${dungeon.rows.map((row) => row[0] ?? '').join('')}`).toMatch(
                /^#+$/,
            );
        },
    );

    it.each([1, 2, 3, 4, 5])('knows where its passages lead (seed %i)', (seed) => {
        const { dungeon, rooms, passages } = carveDungeon(createRng(seed), options);
        const count = (list: { role: string }[], role: string) =>
            list.filter((item) => item.role === role).length;
        expect(count(passages, 'path')).toBe(options.path - 1);
        expect(count(passages, 'branch')).toBe(count(rooms, 'branch'));
        for (const { mouth, direction, points } of passages) {
            expect(points.length).toBeGreaterThan(0);
            for (const point of points) expect(isOpen(dungeon, point)).toBe(true);
            // It really begins at the mouth, two cells wide.
            for (const side of [-1, 1]) {
                const x = mouth.x + direction.x - direction.y * side;
                const y = mouth.y + direction.y + direction.x * side;
                expect(isOpen(dungeon, { x, y })).toBe(true);
            }
        }
    });

    it('is the same for the same seed', () => {
        const plan = (seed: number) => carveDungeon(createRng(seed), options);
        expect(plan(7)).toEqual(plan(7));
        expect(plan(7)).not.toEqual(plan(8));
    });
});

describe('walls', () => {
    const dungeon = {
        origin: { x: 1000, y: 1000 },
        cell: 2,
        rows: ['#######', '#..#..#', '#..#..#', '#.....#', '#######'],
        entrance: { x: 1003, y: 1003 },
    };
    const ground = createGround(content, { rift: { dungeon, props: [] }, plainEntities: [] });

    it('stop a body, and let it slide along without catching', () => {
        const position = { x: 1003, y: 1003 };
        const velocity = { x: -5, y: 5 };
        const passed: number[] = [];
        for (let i = 0; i < 60; i++) {
            position.x += velocity.x / 60;
            position.y += velocity.y / 60;
            velocity.x = -5;
            ground.confine({ position, velocity }, 0.5);
            passed.push(position.y);
            expect(position.x).toBeGreaterThanOrEqual(1002.5 - 1e-9);
        }
        expect(position.y).toBeCloseTo(1007.5, 5);
        const steps = passed.slice(1, 50).map((y, i) => y - (passed[i] ?? y));
        for (const step of steps) expect(step).toBeCloseTo(5 / 60, 5);
    });

    it.each([
        ['in a corner', { x: 1001.02, y: 1001.02 }],
        ['between two rooms', { x: 1006.9, y: 1003 }],
    ])('let out a large body whose middle got inside them, %s', (_, from) => {
        const position = { ...from };
        ground.confine({ position, velocity: { x: 0, y: 0 } }, 0.95);
        expect(isOpen(dungeon, position)).toBe(true);
        const before = { ...position };
        ground.confine({ position, velocity: { x: 0, y: 0 } }, 0.95);
        expect(position).toEqual(before);
    });

    it('are walked around', () => {
        const from = { x: 1004, y: 1003 };
        const to = { x: 1010, y: 1003 };
        const route = ground.route(from, to, 0.5);
        expect(route?.direct).toBe(false);
        const walker = { position: { ...from }, velocity: { x: 0, y: 0 } };
        for (let i = 0; i < 300; i++) {
            const next = ground.route(walker.position, to, 0.5);
            if (!next || next.distance < 0.2) break;
            walker.position.x += next.direction.x * 0.1;
            walker.position.y += next.direction.y * 0.1;
            ground.confine(walker, 0.5);
        }
        expect(Math.hypot(walker.position.x - to.x, walker.position.y - to.y)).toBeLessThan(0.3);
    });

    it('have no way between the town and a dungeon', () => {
        expect(ground.route(still, dungeon.entrance, 0.5)).toBeUndefined();
    });
});

describe('a rift', () => {
    it('opens at the stone, one at a time', async () => {
        const { world, use, find } = setup();
        expect(world.rift).toBeNull();
        await use();
        expect(world.plainEntities).toContainEqual(
            expect.objectContaining({ kind: 'gate', position: gate }),
        );
        expect(find('boss').asleep).toBe(true);
    });

    it('is entered through the portal', async () => {
        const { world, hero, use, enter, isInRift } = setup();
        await use();
        await enter();
        expect(isInRift()).toBe(true);
        const { x, y } = world.rift?.dungeon.entrance ?? still;
        expect(Math.hypot(hero.position.x - x, hero.position.y - y)).toBeLessThan(4);
    });

    it('lets a player go home, healed, and return to the same spot', async () => {
        const { hero, run, use, enter, isInRift } = setup();
        await use();
        await enter();
        await run(0.3, { move: { x: 0, y: 1 } });
        await run(0.3);
        hero.health = 10;
        const left = { ...hero.position };
        await run(1.2, { skill: 'recall' });
        expect(hero.position).toEqual(arrival);
        expect(hero.health).toBe(50);
        await enter();
        expect(isInRift()).toBe(true);
        expect(Math.hypot(hero.position.x - left.x, hero.position.y - left.y)).toBeLessThan(4);
    });

    it('does not let a player go home while being hit or moving', async () => {
        const { world, hero, run, use, enter, isInRift, put, find } = setup();
        await use();
        await enter();
        await run(0.5, { skill: 'recall' });
        expect(hero.action?.skill).toBe('home');
        await run(0.1, { move: { x: 0, y: 1 } });
        expect(hero.action).toBeNull();

        put(find('mob'), { x: hero.position.x + 1, y: hero.position.y });
        await run(2, { skill: 'recall' });
        expect(hero.health).toBeLessThan(50);
        expect(isInRift()).toBe(true);
        expect(world.rift).not.toBeNull();
    });

    it('leaves monsters asleep until a player comes close', async () => {
        const { hero, run, use, put, find } = setup();
        await use();
        const mob = find('mob');
        const start = { ...mob.position };
        await run(1);
        expect(mob).toMatchObject({ asleep: true, position: start });
        put(hero, { x: mob.position.x + 5, y: mob.position.y });
        await run(0.5);
        expect(mob.asleep).toBe(false);
        expect(mob.position.x).toBeGreaterThan(start.x);
    });

    it('opens a way out once the boss is dead, and stays until it is closed', async () => {
        const { world, hero, run, use, enter, put, find } = setup();
        await use();
        await enter();
        const boss = find('boss');
        const den = { ...boss.position };
        put(hero, { x: den.x - 1.8, y: den.y });
        boss.health = 5;
        await run(0.5, { skill: 0 });
        expect(world.rift?.completedAt).toBeDefined();
        expect(world.plainEntities).toContainEqual(
            expect.objectContaining({ kind: 'exit', position: den }),
        );
        await run(3);
        expect(world.rift).not.toBeNull();
        await run(0.5, { move: { x: 1, y: 0 } });
        expect(hero.position.x).toBeLessThan(100);
    });

    it('does not take a player who already stands where the way out appears', async () => {
        const { world, hero, run, use, enter, isInRift, put, find } = setup();
        await use();
        await enter();
        const boss = find('boss');
        put(hero, boss.position);
        boss.health = 5;
        await run(0.5, { skill: 0 });
        expect(world.rift?.completedAt).toBeDefined();
        await run(1);
        expect(isInRift()).toBe(true);
        expect(hero.health).toBe(50);
    });

    it('gets everyone inside back on their feet when the boss dies, and remembers when', async () => {
        const { world, hero, run, use, enter, put, find } = setup();
        await use();
        const { openedAt } = world.rift ?? {};
        await enter();
        const boss = find('boss');
        put(hero, { x: boss.position.x - 1.8, y: boss.position.y });
        const fallen = spawnActor(world, content, 'hero', { ...hero.position });
        Object.assign(fallen, { health: 0, respawnIn: 1000 });
        const outsider = spawnActor(world, content, 'hero', still);
        hero.health = outsider.health = 10;
        boss.health = 5;
        await run(0.5, { skill: 0 });
        expect([hero.health, fallen.health, outsider.health]).toEqual([50, 50, 10]);
        expect(Math.abs(fallen.position.x - hero.position.x)).toBeLessThan(2);
        const { completedAt = 0 } = world.rift ?? {};
        expect(completedAt).toBeGreaterThan(openedAt ?? Infinity);

        // Changing one's mind about closing it doesn't undo that.
        put(outsider, { x: stone.x, y: stone.y + 2.5 });
        await run(1 / 60, { interact: true }, outsider);
        expect(world.rift?.closesAt).toBeDefined();
        await run(1 / 60, { interact: true }, outsider);
        expect(world.rift).toMatchObject({ openedAt, completedAt });
        expect(world.rift).not.toHaveProperty('closesAt');
    });

    it('closes at once when empty, and takes everything in it along', async () => {
        const { world, run, use } = setup();
        await use();
        await run(0.1);
        await use();
        expect(world.rift).toBeNull();
        expect(world.actors.map(({ kind }) => kind)).toEqual(['hero']);
        expect(world.plainEntities.map(({ kind }) => kind)).toEqual(['stone']);
    });

    it('keeps its map while it goes on, so that it only has to be sent once', async () => {
        const { world, run, use, enter, find } = setup();
        await use();
        const { dungeon, props } = world.rift ?? {};
        await enter();
        find('boss').health = 0;
        await run(0.1);
        expect(world.rift?.completedAt).toBeDefined();
        expect(world.rift?.dungeon).toBe(dungeon);
        expect(world.rift?.props).toBe(props);
    });

    it('warns players inside, then sends them home', async () => {
        const { world, simulation, hero, run, use, enter, isInRift } = setup();
        await use();
        const friend = spawnActor(world, content, 'hero', still);
        await enter(friend);
        expect(isInRift(friend)).toBe(true);
        await use();
        expect(world.rift?.closesAt).toBeDefined();

        // Changing one's mind keeps it open.
        await use();
        await run(2.5);
        expect(isInRift(friend)).toBe(true);

        await use();
        await run(1.5);
        expect(isInRift(friend)).toBe(true);
        await run(1);
        expect(world.rift).toBeNull();
        expect(friend.position).toEqual(arrival);
        expect(world.actors).toEqual([hero, friend]);
        await simulation.step(new Map());
    });

    it('returns the dead to its entrance, and to the town once it is gone', async () => {
        const { world, hero, run, use, enter, put, find } = setup();
        await use();
        await enter();
        const { entrance } = world.rift?.dungeon ?? { entrance: still };
        put(hero, { x: entrance.x + 2, y: entrance.y });
        const mob = find('mob');
        put(mob, { x: hero.position.x + 1, y: hero.position.y });
        hero.health = 1;
        while (hero.health > 0) await run(1 / 60);
        mob.health = 0;
        await run(1);
        expect(hero).toMatchObject({ health: 50, position: entrance });
    });
});

describe('a copy of a world with an open rift', () => {
    /** Goes on from a copy of an open rift, kept as a file keeps it, and kills its boss. */
    async function finish(change: (rift: Record<string, unknown>) => void = () => {}) {
        const { world, hero, use, put, find } = setup();
        await use();
        const den = { ...find('boss').position };
        const copy = JSON.parse(JSON.stringify(world)) as typeof world;
        change(copy.rift as unknown as Record<string, unknown>);
        // Such as after it has followed someone.
        const simulation = createSimulation(content, copy, strictHost);
        const boss = copy.actors.find(({ kind }) => kind === 'boss');
        const user = copy.actors.find(({ id }) => id === hero.id);
        if (!boss || !user) throw new Error('Lost on the way');
        put(boss, { x: den.x + 1, y: den.y });
        boss.health = 0;
        const step = (interact = false) => {
            const input = { move: still, aim: ahead, ...(interact && { interact: true as const }) };
            return simulation.step(new Map([[user.id, input]]));
        };
        await step();
        return { copy, den, step };
    }

    it('can be finished, and closed with everything that belongs to it', async () => {
        const { copy, den, step } = await finish();
        expect(copy.rift?.completedAt).toBeDefined();
        expect(copy.completedRiftLevel).toBe(1);
        expect(copy.plainEntities).toContainEqual(
            expect.objectContaining({ kind: 'exit', position: den }),
        );
        await step(true);
        expect(copy.rift).toBeNull();
        expect(copy.plainEntities.map(({ kind }) => kind)).toEqual(['stone']);
    });

    it('can be, too, if it was saved before rifts knew their boss and portal', async () => {
        const { copy, step } = await finish((rift) => {
            delete rift.boss;
            delete rift.portal;
        });
        expect(copy.rift?.completedAt).toBeDefined();
        expect(copy.plainEntities.map(({ kind }) => kind)).toContain('exit');
        await step(true);
        expect(copy.rift).toBeNull();
        expect(copy.plainEntities.map(({ kind }) => kind)).toEqual(['stone']);
    });
});

describe('the level of a rift', () => {
    /** A game whose rifts have three levels, with what `generate` was told. */
    function setupLevels(levels?: NonNullable<Content['rift']>['levels']) {
        const told: (number | undefined)[] = [];
        const { rift } = content;
        if (!rift) throw new Error('No rift');
        const leveled: Content = {
            ...content,
            levels: { thresholds: [10, 20, 30, 40, 50], worth: { ordinary: 1, ranks: {} } },
            rift: {
                ...rift,
                ...(levels && { levels }),
                generate(rng, players, level) {
                    told.push(level);
                    return rift.generate(rng, players, level);
                },
            },
        };
        return { ...setup(1, leveled), told, leveled };
    }

    it('is that of whoever opens it if it is open, unless they choose another one', async () => {
        const { world, hero, told, run, use } = setupLevels({ highest: 5, ahead: 2, completed: 1 });
        const openAndClose = async (choice?: number) => {
            await run(1 / 60, { interact: true, ...(choice !== undefined && { choice }) });
            const level = world.rift?.level;
            await use();
            await run(0.1);
            expect(world.rift).toBeNull();
            return level;
        };
        expect(await openAndClose()).toBe(1);
        expect(await openAndClose(3)).toBe(3);
        hero.experience = 10;
        expect(await openAndClose()).toBe(2);
        // Theirs isn't open.
        hero.experience = 40;
        expect(await openAndClose()).toBe(3);
        expect(told).toEqual([1, 3, 2, 3]);
    });

    it('can be so many above the highest completed one, up to the last, and shops go by the next', () => {
        const { leveled } = setupLevels({ highest: 5, ahead: 3 });
        const at = (completedRiftLevel?: number) => {
            const world = completedRiftLevel === undefined ? {} : { completedRiftLevel };
            return [getOpenRiftLevel(leveled, world), getNextRiftLevel(leveled, world)];
        };
        expect([undefined, 1, 2, 4, 5].map(at)).toEqual([
            [3, 1],
            [4, 2],
            [5, 3],
            [5, 5],
            [5, 5],
        ]);
        const who = { experience: 40 };
        expect(getRiftChoice(leveled, {}, who)).toEqual({ open: 3, offered: 3, level: 5 });
        expect(getRiftChoice(leveled, {}, { experience: 10 })).toMatchObject({ offered: 2 });
    });

    it('goes on from the highest one completed after skipping some, and never back', async () => {
        const { world, leveled, run, use, find, simulation, hero } = setupLevels({
            ...{ highest: 9, ahead: 3 },
        });
        const complete = async (choice: number) => {
            await run(1 / 60, { interact: true, choice });
            find('boss').health = 0;
            await run(0.1);
            await use();
            await run(0.1);
            return [world.completedRiftLevel, getOpenRiftLevel(leveled, world)];
        };
        expect(await complete(3)).toEqual([3, 6]);
        expect(await complete(1)).toEqual([3, 6]);
        expect(await complete(6)).toEqual([6, 9]);
        // One that a tool opened before its time counts for nothing.
        world.completedRiftLevel = 1;
        simulation.interventions.openRift(hero, 9);
        find('boss').health = 0;
        await run(0.1);
        expect(world.completedRiftLevel).toBe(1);
    });

    it('is only one that is open', async () => {
        const { world, run } = setupLevels({ highest: 3, completed: 1 });
        for (const choice of [3, 0, 1.5]) await run(1 / 60, { interact: true, choice });
        expect(world.rift).toBeNull();
    });

    it('opens the next when the boss of the highest open one dies, up to the last', async () => {
        const { world, leveled, run, find } = setupLevels({ highest: 3 });
        const open: number[] = [];
        for (const choice of [1, 1, 2, 3]) {
            await run(1 / 60, { interact: true, choice });
            find('boss').health = 0;
            await run(0.1);
            open.push(getOpenRiftLevel(leveled, world));
            // Closes it.
            await run(1 / 60, { interact: true });
            await run(0.1);
            expect(world.rift).toBeNull();
        }
        expect(open).toEqual([2, 2, 3, 3]);
    });

    it('is always 1 where rifts have no levels, also after the boss', async () => {
        const { world, leveled, told, run, use, find } = setupLevels();
        await use();
        find('boss').health = 0;
        await run(0.1);
        expect(told).toEqual([1]);
        expect(getOpenRiftLevel(leveled, world)).toBe(1);
    });

    /** One whose stone passes on what was chosen, with what `generate` was told. */
    function setupDifficulties() {
        const { rift, entities } = content;
        if (!rift || !entities?.stone) throw new Error('No rift');
        const told: (string | undefined)[] = [];
        const odds = [1, 1, 1, 1, 1] as const;
        const played: Content = {
            ...content,
            entities: {
                ...entities,
                stone: {
                    ...entities.stone,
                    interact(ctx) {
                        if (!ctx.rift) ctx.openRift(ctx.choice, ctx.difficulty);
                        else if (ctx.rift.closesAt === undefined) ctx.closeRift();
                        else ctx.keepRift();
                    },
                },
            },
            rift: {
                ...rift,
                levels: { highest: 3 },
                difficulties: {
                    easy: { name: 'Easy', text: '', tierOdds: odds },
                    grim: { name: 'Grim', text: '', tierOdds: odds },
                },
                generate(rng, players, level, _wish, difficulty) {
                    told.push(difficulty);
                    return rift.generate(rng, players, level);
                },
            },
        };
        const name = (one: Pick<Rift, 'difficulty'>) =>
            getSpecialDifficulty(played.rift ?? {}, one);
        return { ...setup(1, played), told, played, name };
    }
    const chooseGrim = { interact: true, choice: 1, difficulty: 'grim' } as const;

    it('goes with a difficulty, which is kept unless it is the first', async () => {
        const { world, told, run, use, name } = setupDifficulties();
        await run(1 / 60, chooseGrim);
        expect(world.rift).toMatchObject({ level: 1, difficulty: 'grim' });
        expect(world.rift && name(world.rift)).toBe('Grim');
        spawnActor(world, content, 'hero', world.rift?.dungeon.entrance ?? still);
        // Closing it, and then not.
        await use();
        await use();
        expect(world.rift?.closesAt).toBeUndefined();
        expect(world.rift?.difficulty).toBe('grim');
        expect(world.rift && getRiftBase(world.rift).difficulty).toBe('grim');
        expect(told).toEqual(['grim']);
    });

    it('goes with the first difficulty where none is chosen, or where a world has none', async () => {
        const { world, run, use, played, name } = setupDifficulties();
        await run(1 / 60, { ...chooseGrim, difficulty: 'easy' });
        expect(world.rift).not.toHaveProperty('difficulty');
        await use();
        await run(0.1);
        await use();
        expect(world.rift).not.toHaveProperty('difficulty');
        expect(getDifficulty(played.rift ?? {}, {})?.key).toBe('easy');
        // Such as one from a version that had it.
        expect(getDifficulty(played.rift ?? {}, { difficulty: 'gone' })?.key).toBe('easy');
        expect(name({})).toBeUndefined();
        expect(getDifficulty({}, {})).toBeUndefined();
    });

    it('opens nothing on a difficulty that there isn’t', async () => {
        const { world, run } = setupDifficulties();
        for (const difficulty of ['worse', 'Grim', 'toString', ''])
            await run(1 / 60, { ...chooseGrim, difficulty });
        expect(world.rift).toBeNull();
    });

    it('opens the next on any difficulty', async () => {
        const { world, played, run, find } = setupDifficulties();
        await run(1 / 60, chooseGrim);
        find('boss').health = 0;
        await run(0.1);
        expect(getOpenRiftLevel(played, world)).toBe(2);
    });

    it('stays the same when someone changes their mind about closing it', async () => {
        const { world, run, use } = setupLevels({ highest: 3, completed: 1 });
        await run(1 / 60, { interact: true, choice: 2 });
        spawnActor(world, content, 'hero', world.rift?.dungeon.entrance ?? still);
        await use();
        expect(world.rift?.closesAt).toBeDefined();
        await use();
        expect(world.rift).toMatchObject({ level: 2 });
        expect(world.rift).not.toHaveProperty('closesAt');
    });
});
