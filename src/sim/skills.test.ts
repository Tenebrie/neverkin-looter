import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { chase } from './ai.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import { createSimulation } from './simulation.ts';
import type { ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body: ActorDef = {
    team: 'players',
    radius: 0.5,
    acceleration: 1000,
    maxHealth: 100,
    moveSpeed: 5,
    skills: ['big', 'small'],
    respawnTime: 0.5,
};
const basics: SkillDef = {
    windup: 0.1,
    recovery: 0.1,
    moveFactor: 1,
    area: { range: 2, arc: Math.PI * 2 },
    execute() {},
};
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: body,
        brute: { ...body, team: 'monsters', think: chase },
    },
    skills: {
        big: { ...basics, cooldown: 1, interruptible: true },
        small: {
            ...basics,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 1);
            },
        },
    },
};

const still = { x: 0, y: 0 };
const use = (skill?: number, move = still): ActorInput => ({
    move,
    aim: { x: 10, y: 0 },
    ...(skill !== undefined && { skill }),
});

function setup() {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', still);
    /** Which skill took effect, and in which tick. */
    const used: { tick: number; skill: string; actor: number }[] = [];
    const run = async (ticks: number, input: ActorInput) => {
        for (let i = 0; i < ticks; i++) {
            for (const event of await simulation.step(new Map([[hero.id, input]]))) {
                if (event.type === 'skill') {
                    used.push({ tick: world.tick, skill: event.skill, actor: event.actor });
                }
            }
        }
    };
    return { world, hero, used, run };
}

describe('cooldowns', () => {
    it('start when the skill takes effect, and end exactly on time', async () => {
        const { used, run } = setup();
        await run(TICK_RATE * 2.5, use(0));
        const [first = 0, second = 0, third = 0] = used.map(({ tick }) => tick);
        // The wind-up of the next use comes on top.
        const cycle = TICK_RATE * 1.1;
        expect(second - first).toBeGreaterThanOrEqual(cycle - 1);
        expect(second - first).toBeLessThanOrEqual(cycle);
        expect(third - second).toBe(second - first);
    });

    it('leave other skills usable', async () => {
        const { used, run } = setup();
        await run(12, use(0));
        await run(12, use(1));
        expect(used.map(({ skill }) => skill)).toEqual(['big', 'small']);
    });

    it('cost nothing if the skill is interrupted', async () => {
        const { hero, used, run } = setup();
        await run(3, use(0));
        await run(1, use(undefined, { x: 1, y: 0 }));
        expect(hero.action).toBeNull();
        expect(hero.cooldowns).toEqual({});
        expect(used).toEqual([]);
    });

    it('are gone after dying', async () => {
        const { world, hero, run } = setup();
        await run(12, use(0));
        expect(hero.cooldowns).toHaveProperty('big');
        hero.health = 1;
        spawnActor(world, content, 'brute', { x: 1.5, y: 0 });
        for (let i = 0; i < 40 && hero.health > 0; i++) await run(1, use());
        expect(hero.health).toBe(0);
        expect(hero.cooldowns).toEqual({});
    });

    it('make monsters use their next skill', async () => {
        const { world, used, run } = setup();
        const brute = spawnActor(world, content, 'brute', { x: 1.5, y: 0 });
        await run(TICK_RATE, use());
        const theirs = used.filter(({ actor }) => actor === brute.id).map(({ skill }) => skill);
        expect(theirs.slice(0, 3)).toEqual(['big', 'small', 'small']);
    });
});

it('critical hits deal their bonus as often as their chance says', async () => {
    const criticalContent: Content = {
        ...content,
        actors: {
            hero: { ...body, critical: { chance: 0.25, bonus: 0.5 } },
            dummy: { ...body, team: 'monsters', maxHealth: 1e6 },
        },
    };
    const world = createWorld(1);
    const simulation = createSimulation(criticalContent, world, strictHost);
    const hero = spawnActor(world, criticalContent, 'hero', still);
    spawnActor(world, criticalContent, 'dummy', { x: 1, y: 0 });
    const hits: { amount: number; critical: boolean }[] = [];
    for (let i = 0; i < 12_000; i++) {
        for (const event of await simulation.step(new Map([[hero.id, use(1)]]))) {
            if (event.type !== 'hit') continue;
            hits.push({ amount: event.amount, critical: event.critical ?? false });
        }
    }
    expect(hits.length).toBeGreaterThan(900);
    for (const { amount, critical } of hits) expect(amount).toBe(critical ? 1.5 : 1);
    const share = hits.filter(({ critical }) => critical).length / hits.length;
    expect(Math.abs(share - 0.25)).toBeLessThan(0.05);
});
