import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { chase } from './ai.ts';
import type { Content } from './content.ts';
import { DUNGEON_ORIGIN } from './dungeon.ts';
import { giveBuff } from './buffs.ts';
import type { Pen } from './pens.ts';
import { isInPen } from './pens.ts';
import type { PlacedMonster, TrainingDef } from './rift.ts';
import { getOpenRift } from './rift.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const still = { x: 0, y: 0 };
const body = { radius: 0.5, moveSpeed: 6, acceleration: 1000 };
const around = { range: 4, arc: Math.PI * 2 };
const quick = { windup: 0, recovery: 0.05, moveFactor: 1, area: around };
const at = (x: number, y: number): Vec2 => ({
    x: DUNGEON_ORIGIN.x + x,
    y: DUNGEON_ORIGIN.y + y,
});

/** Two pens side by side, 12 wide and 12 deep, over a middle of 26 by 8. */
const ROWS = [
    '###############',
    ...Array.from({ length: 6 }, () => '#......#......#'),
    ...Array.from({ length: 4 }, () => '#.............#'),
    '###############',
];
const MIDDLE = at(15, 18);
const PENS: Pen[] = [
    { name: 'Mobs', pack: 'mob', area: { at: at(8, 8), width: 12, depth: 12 }, gate: at(8, 14) },
    { name: 'Odd', pack: 'odd', area: { at: at(22, 8), width: 12, depth: 12 }, gate: at(22, 14) },
];
/** Those of the second pen have another one each time they come back. */
const MOODS = ['glad', 'sad'];

const training: TrainingDef = {
    build: () => ({
        dungeon: { origin: { ...DUNGEON_ORIGIN }, cell: 2, rows: ROWS, entrance: { ...MIDDLE } },
        props: [],
        pens: PENS.map((pen) => ({ ...pen })),
    }),
    rollPack: (_rng, { pack, area }, { level = 1 }, _players, last) => {
        const mood = MOODS.find((one) => !(one in (last?.[0]?.buffs ?? {}))) ?? '';
        return [-2, 2].map((x): PlacedMonster => ({
            kind: pack,
            position: { x: area.at.x + x, y: area.at.y - 2 },
            buffs: { tough: level - 1, ...(pack === 'odd' && { [mood]: 1 }) },
        }));
    },
};

const content: Content = {
    room: { width: 30, height: 30 },
    actors: {
        hero: {
            ...{ ...body, team: 'players', maxHealth: 50, respawnTime: 5 },
            skills: ['poke', 'smite', 'leave'],
        },
        mob: { ...body, team: 'monsters', maxHealth: 20, skills: ['bite'], think: chase },
        odd: { ...body, team: 'monsters', maxHealth: 20, skills: ['mire'], think: chase },
    },
    skills: {
        poke: {
            ...quick,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 1);
            },
        },
        smite: {
            ...quick,
            cooldown: 60,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 1000);
            },
        },
        leave: { ...quick, execute: (ctx) => ctx.goHome() },
        bite: {
            ...{ windup: 0.1, recovery: 0.3, moveFactor: 0 },
            area: { range: 1.5, arc: Math.PI },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
        /** Goes off much later, wherever anyone is by then and whatever has become of its user. */
        mire: {
            ...{ ...quick, cooldown: 60, area: { range: 30, arc: Math.PI * 2 } },
            outlivesUser: true,
            async execute(ctx) {
                const spot = { ...ctx.user.position };
                await ctx.telegraph(spot, 50, 1);
                ctx.explode(spot, 50, 7);
            },
        },
        split: {
            ...{ ...quick, outlivesUser: true },
            execute: (ctx) => ctx.summon('mob', ctx.user.position),
        },
    },
    buffs: {
        tough: { maxStacks: 9, healthAdded: 10 },
        glad: {},
        sad: {},
        splitting: { castsOnDeath: 'split' },
        slow: { seconds: 60, moveFactor: 0.5 },
    },
    entities: { gate: { reach: 1 }, exit: { reach: 1 } },
    levels: { thresholds: [1000], worth: { ordinary: 5, ranks: {} } },
    rift: {
        portal: { kind: 'gate', position: { x: 8, y: 0 } },
        ...{ arrival: { x: 8, y: 4 }, exit: 'exit', closeDelay: 1, training },
        generate: () => ({
            dungeon: training.build('cave').dungeon,
            ...{ props: [], monsters: [], exit: { ...MIDDLE }, tileset: 'cave' },
        }),
    },
};

const [POKE, SMITE, LEAVE] = [0, 1, 2];

function setup({ level = 1 } = {}) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const { interventions } = simulation;
    const join = () => spawnActor(world, content, 'hero', still);
    const hero = join();
    interventions.train(hero, 'cave', level);
    const run = async (seconds: number, input: Partial<ActorInput> = {}, actor = hero) => {
        const events = [];
        for (let tick = 0; tick < Math.round(seconds * 60); tick++) {
            const aim = { x: actor.position.x + 1, y: actor.position.y };
            const acting = { move: still, aim, ...input };
            events.push(...(await simulation.step(new Map([[actor.id, acting]]))));
        }
        return events;
    };
    /** The one step in which a skill is used and takes effect. */
    const use = async (skill: number, actor = hero) => {
        await run(0.1, {}, actor);
        await run(1 / 60, { skill }, actor);
        return run(1 / 60, {}, actor);
    };
    const listPack = (pen: number) => world.actors.filter((actor) => actor.pen === pen);
    const areAsleep = (pen: number) => listPack(pen).map(({ asleep }) => asleep === true);
    const put = (actor: Actor, [x, y]: readonly [number, number]) =>
        void (actor.position = at(x, y));
    return { world, interventions, simulation, join, hero, run, use, listPack, areAsleep, put };
}

/** Right among the first pack, right among the second, and inside the first gate but away from everyone. */
const [AMONG_MOBS, AMONG_ODD, INSIDE] = [
    [8, 6],
    [22, 6],
    [8, 13],
] as const;

describe('a pack in a pen', () => {
    it('rests beside a player until one of it is hit, and then all of it fights, but no other', async () => {
        const { hero, run, use, put, areAsleep } = setup();
        put(hero, AMONG_MOBS);
        await run(2);
        expect(areAsleep(0)).toEqual([true, true]);
        await use(POKE);
        await run(0.3);
        expect(areAsleep(0)).toEqual([false, false]);
        expect(areAsleep(1)).toEqual([true, true]);
        expect(hero.health).toBeLessThan(50);
    });

    it('wakes as well when the hit kills at once', async () => {
        const { hero, use, run, put, listPack, areAsleep } = setup();
        put(hero, AMONG_MOBS);
        const [near, far] = listPack(0);
        if (!near || !far) throw new Error('Nobody there');
        far.position = at(3, 3);
        put(hero, [10, 9]);
        near.position = at(10, 8);
        await use(SMITE);
        await run(1 / 60);
        expect(listPack(0)).toEqual([far]);
        expect(areAsleep(0)).toEqual([false]);
    });

    it('comes back asleep and whole at once when the last of it is dead, over and over', async () => {
        const { hero, use, put, listPack, areAsleep } = setup({ level: 2 });
        put(hero, AMONG_MOBS);
        for (let round = 0; round < 3; round++) {
            const before = listPack(0).map(({ id }) => id);
            await use(SMITE);
            hero.cooldowns = {};
            const now = listPack(0);
            expect(now.map(({ health }) => health)).toEqual([30, 30]);
            expect(now.some(({ id }) => before.includes(id))).toBe(false);
            expect(areAsleep(0)).toEqual([true, true]);
        }
    });

    it('is only dead once those are too who took the place of the last', async () => {
        const { hero, use, run, put, listPack } = setup();
        put(hero, AMONG_MOBS);
        for (const one of listPack(0)) giveBuff(content, one, 'splitting', one.id);
        await use(SMITE);
        expect(listPack(0)).toHaveLength(2);
        expect(listPack(0).every(({ summoned }) => summoned)).toBe(true);
        hero.cooldowns = {};
        await use(SMITE);
        await run(1 / 60);
        expect(listPack(0).map(({ summoned }) => summoned)).toEqual([undefined, undefined]);
    });

    it('comes back as another one if it is made that way, but starts over as the same', async () => {
        const { hero, use, run, put, listPack } = setup();
        const readMood = () => Object.keys(listPack(1)[0]?.buffs ?? {});
        expect(readMood()).toEqual(['glad']);
        put(hero, AMONG_ODD);
        await use(SMITE);
        expect(readMood()).toEqual(['sad']);
        await use(POKE);
        await run(0.1);
        put(hero, [15, 18]);
        await run(0.1);
        expect(readMood()).toEqual(['sad']);
    });

    it('starts over in its place, whole and without buffs, once nobody is left in the pen', async () => {
        const { hero, use, run, put, listPack, areAsleep } = setup();
        const places = listPack(0).map(({ position }) => ({ ...position }));
        put(hero, AMONG_MOBS);
        await use(POKE);
        for (const one of listPack(0)) giveBuff(content, one, 'slow', hero.id);
        put(hero, INSIDE);
        await run(1);
        expect(listPack(0).map(({ position }) => position)).not.toEqual(places);
        expect(areAsleep(0)).toEqual([false, false]);
        put(hero, [8, 17]);
        await run(1 / 60);
        const pack = listPack(0);
        expect(pack.map(({ position }) => position)).toEqual(places);
        expect(pack.map(({ health, buffs }) => [health, Object.keys(buffs)])).toEqual([
            [20, []],
            [20, []],
        ]);
        expect(areAsleep(0)).toEqual([true, true]);
    });

    it('takes along what it left behind', async () => {
        const { hero, use, run, put } = setup();
        put(hero, AMONG_ODD);
        const begun = [...(await use(POKE)), ...(await run(0.2))];
        expect(begun.some(({ type }) => type === 'telegraph')).toBe(true);
        put(hero, [15, 18]);
        const after = await run(2);
        expect(after.some(({ type }) => type === 'cancel')).toBe(true);
        expect(hero.health).toBe(50);
    });

    it('never leaves the pen, nor minds whoever is outside', async () => {
        const { world, hero, join, run, use, put, listPack } = setup();
        const friend = join();
        put(friend, [8, 15]);
        put(hero, AMONG_MOBS);
        await use(POKE);
        hero.invulnerable = true;
        for (let i = 0; i < 20; i++) {
            put(hero, INSIDE);
            await run(0.1);
            const [pen] = world.rift?.training?.pens ?? [];
            expect(pen && listPack(0).every(({ position }) => isInPen(pen, position))).toBe(true);
        }
        expect(friend.health).toBe(50);
    });

    it('goes on for as long as one of two players stays', async () => {
        const { hero, join, run, use, put, areAsleep } = setup();
        const friend = join();
        put(friend, AMONG_MOBS);
        put(hero, AMONG_MOBS);
        await use(POKE);
        await run(0.1);
        for (const one of [hero, friend]) one.invulnerable = true;
        put(hero, [15, 18]);
        await run(0.5);
        expect(areAsleep(0)).toEqual([false, false]);
        put(friend, [15, 18]);
        await run(1 / 60);
        expect(areAsleep(0)).toEqual([true, true]);
    });
});

describe('a place for training', () => {
    it('brings the dead back to its middle at once, whole and with nothing on them', async () => {
        const { hero, use, run, put, areAsleep } = setup();
        put(hero, AMONG_MOBS);
        giveBuff(content, hero, 'slow', hero.id);
        hero.health = 5;
        await use(POKE);
        const events = await run(1);
        expect(events.filter(({ type }) => type === 'death')).toHaveLength(1);
        expect(hero).toMatchObject({ health: 50, position: MIDDLE, buffs: {}, cooldowns: {} });
        expect(areAsleep(0)).toEqual([true, true]);
    });

    it('gives no experience, and leaves nothing behind that a rift remembers', async () => {
        const { world, hero, use, put, interventions } = setup();
        const { experience } = hero;
        put(hero, AMONG_MOBS);
        await use(SMITE);
        expect(hero.experience).toBe(experience);
        interventions.train(hero, 'other', 1);
        for (const key of ['riftPlaces', 'riftsClosed', 'completedRiftLevel'] as const)
            expect(world[key]).toBeUndefined();
    });

    it('changes its level around those who are there, and takes them along to another place', () => {
        const { world, hero, join, interventions, listPack, put } = setup();
        const friend = join();
        put(hero, INSIDE);
        interventions.train(hero, 'cave', 3);
        expect(hero.position).toEqual(at(...INSIDE));
        expect(world.rift?.level).toBe(3);
        expect(listPack(0).map(({ health }) => health)).toEqual([40, 40]);
        // Someone who joins changes nothing.
        const pack = listPack(0);
        interventions.train(friend, 'cave', 3);
        expect(friend.position).toEqual(MIDDLE);
        expect(listPack(0)).toEqual(pack);
        // The same again takes one back to the middle.
        interventions.train(hero, 'cave', 3);
        expect(hero.position).toEqual(MIDDLE);

        put(friend, INSIDE);
        interventions.train(hero, 'other', 3);
        expect(world.rift?.tileset).toBe('other');
        expect([hero.position, friend.position]).toEqual([MIDDLE, MIDDLE]);
        expect(world.actors).toHaveLength(6);
    });

    it('is left as a rift is, which the town knows nothing of, and makes way for one', async () => {
        const { world, hero, use, interventions } = setup();
        await use(LEAVE);
        expect(hero.position).toEqual({ x: 8, y: 4 });
        expect(world.rift?.training).toBeDefined();
        expect(getOpenRift(world)).toBeNull();
        expect(world.plainEntities).toEqual([]);
        interventions.openRift(hero, 1);
        expect(getOpenRift(world)).toBe(world.rift);
        expect(world.actors).toEqual([hero]);
    });

    it('goes on in a world that was kept', async () => {
        const { world, hero, run, use, put } = setup();
        put(hero, AMONG_MOBS);
        await use(POKE);
        await run(0.1);
        const kept = structuredClone(world);
        const later = createSimulation(content, kept, strictHost);
        const own = kept.actors.find(({ id }) => id === hero.id);
        if (!own) throw new Error('Nobody there');
        own.position = { ...MIDDLE };
        await later.step(new Map());
        const pack = kept.actors.filter(({ pen }) => pen === 0);
        expect(pack.map(({ asleep, health }) => [asleep, health])).toEqual([
            [true, 20],
            [true, 20],
        ]);
    });
});
