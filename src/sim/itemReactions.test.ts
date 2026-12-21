import { beforeEach, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content } from './content.ts';
import type { BodyDef, ItemDef } from './items.ts';
import { createSimulation } from './simulation.ts';
import type { ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const slot = { at: { x: 0, y: 0 }, size: { width: 1, height: 1 } };
const body: BodyDef = {
    slots: [
        { ...slot, name: 'a', label: 'A', takes: 'trinket' },
        { ...slot, name: 'b', label: 'B', takes: 'trinket' },
    ],
    size: { width: 2, height: 1 },
    portrait: { at: { x: 0, y: 0 }, size: { width: 1, height: 1 }, facing: 0 },
};
const trinket = { wornOn: 'trinket', shape: ['#'], icon: '', name: '' } as const;

/** What the items noticed, in order. */
let heard: string[] = [];

const items: Record<string, ItemDef> = {
    // Hits again with every hit, which must not set itself off.
    echo: {
        ...trinket,
        react: {
            hit(ctx, { target, amount, cause }) {
                heard.push(`hit ${amount} ${cause ?? 'skill'}`);
                ctx.damage(target, 1, { physical: 1 });
            },
        },
    },
    // Finishes off whatever its wearer hits, and notes every kill.
    finisher: {
        ...trinket,
        react: {
            hit(ctx, { target }) {
                ctx.damage(target, 1000, { physical: 1 });
            },
            kill(_, { target }) {
                heard.push(`kill ${target.kind}`);
            },
        },
    },
    // Each kill blows up whoever is near, which may kill again.
    mine: {
        ...trinket,
        react: {
            kill(ctx, { target, had }) {
                heard.push(`kill ${target.kind} ${had['marked']?.stacks ?? 0}`);
                ctx.explode(target.position, 2, 100, { fire: 1 });
            },
        },
    },
    sponge: {
        ...trinket,
        react: {
            absorbed(_, { type, amount }) {
                heard.push(`absorbed ${type} ${amount}`);
            },
        },
    },
    pacer: {
        ...trinket,
        react: {
            update(ctx) {
                if (ctx.isEvading()) heard.push('evading');
            },
        },
    },
};

const fighter = { radius: 0.5, acceleration: 1000, maxHealth: 100 };
const hero = (wears: string[]): ActorDef => ({
    ...fighter,
    team: 'players',
    moveSpeed: 6,
    skills: ['jab', 'roll'],
    body,
    wears,
});
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        echoer: hero(['echo']),
        miner: hero(['mine']),
        finisher: hero(['finisher']),
        twoEchoes: hero(['echo', 'echo']),
        sponge: { ...hero(['sponge']), stats: { fireResistance: 50 } },
        pacer: hero(['pacer']),
        dummy: { ...fighter, team: 'monsters', moveSpeed: 0, skills: [] },
        burner: {
            ...fighter,
            team: 'monsters',
            moveSpeed: 0,
            skills: ['burn'],
            think: () => ({ move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, skill: 0 }),
        },
        // Hits with mostly physical, and some fire.
        mixer: {
            ...fighter,
            team: 'monsters',
            moveSpeed: 0,
            skills: ['jab'],
            types: { physical: 0.6, fire: 0.4 },
            think: () => ({ move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, skill: 0 }),
        },
        weakling: { ...fighter, maxHealth: 5, team: 'monsters', moveSpeed: 0, skills: [] },
    },
    skills: {
        jab: {
            windup: 0,
            recovery: 1 / TICK_RATE,
            moveFactor: 1,
            area: { range: 3, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
        roll: {
            windup: 0,
            recovery: 10 / TICK_RATE,
            moveFactor: 1,
            area: { range: 1, arc: Math.PI * 2 },
            evades: 5 / TICK_RATE,
            execute() {},
        },
        burn: {
            windup: 0,
            recovery: 1 / TICK_RATE,
            moveFactor: 1,
            area: { range: 3, arc: Math.PI * 2 },
            damageType: 'fire',
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
            },
        },
    },
    buffs: { marked: { maxStacks: 9 } },
    items: { ...items, trinketless: { ...trinket } },
};

beforeEach(() => {
    heard = [];
});

function setup(kind: string, foes: [string, number][]) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const player = spawnActor(world, content, kind, { x: 0, y: 0 });
    const enemies = foes.map(([foe, x]) => spawnActor(world, content, foe, { x, y: 0 }));
    const still = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } };
    const step = (input: Partial<ActorInput> = {}) =>
        simulation.step(new Map([[player.id, { ...still, ...input }]]));
    return { world, player, enemies, step };
}

it('tells items about their wearer’s hits, but not about what items deal', async () => {
    const { step, enemies } = setup('echoer', [['dummy', 1]]);
    await step({ skill: 0 });
    expect(heard).toEqual(['hit 10 skill']);
    expect(enemies[0]!.health).toBe(100 - 10 - 1);
});

it('tells each worn copy of an item', async () => {
    const { step } = setup('twoEchoes', [['dummy', 1]]);
    await step({ skill: 0 });
    expect(heard).toEqual(['hit 10 skill', 'hit 10 skill']);
});

it('tells items about kills, with what the dead had, and items’ kills set off more', async () => {
    const { step, enemies } = setup('miner', [
        ['weakling', 1],
        ['weakling', 2.5],
        ['weakling', 4],
    ]);
    enemies[0]!.buffs = { marked: { stacks: 3, ticksLeft: Infinity, source: 0 } };
    await step({ skill: 0 });
    // The first is jabbed, and each one's blast reaches only the next.
    expect(heard).toEqual(['kill weakling 3', 'kill weakling 0', 'kill weakling 0']);
    expect(enemies.every(({ health }) => health === 0)).toBe(true);
});

it('lets someone that an item finishes off during a hit die once, and tells items once', async () => {
    const { step, enemies } = setup('finisher', [['dummy', 1]]);
    const events = await step({ skill: 0 });
    expect(enemies[0]!.health).toBe(0);
    expect(events.filter(({ type }) => type === 'death')).toHaveLength(1);
    expect(heard).toEqual(['kill dummy']);
});

it('tells items how much their wearer’s resistances took', async () => {
    const { step } = setup('sponge', [['burner', 1]]);
    await step();
    expect(heard).toEqual(['absorbed fire 5']);
});

it('tells items which resistance took a mixed hit, not the hit’s main type', async () => {
    const { step } = setup('sponge', [['mixer', 1]]);
    await step();
    // 4 of the 10 were fire, half of which the fire resistance took. Nothing resists physical.
    expect(heard).toEqual(['absorbed fire 2']);
});

it('tells items every tick, and what their wearer is doing', async () => {
    const { step } = setup('pacer', []);
    await step();
    expect(heard).toEqual([]);
    await step({ skill: 1 });
    await step();
    expect(heard.length).toBeGreaterThan(0);
    expect(new Set(heard)).toEqual(new Set(['evading']));
});
