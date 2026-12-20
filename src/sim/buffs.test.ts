import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import { createSimulation } from './simulation.ts';
import type { ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const still = { x: 0, y: 0 };
const body: ActorDef = {
    team: 'monsters',
    radius: 0.5,
    moveSpeed: 6,
    acceleration: 1000,
    maxHealth: 100,
    skills: [],
};
const basics: SkillDef = {
    windup: 0,
    recovery: 0.1,
    moveFactor: 1,
    area: { range: 4, arc: Math.PI * 2 },
    execute() {},
};
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: {
            ...body,
            team: 'players',
            skills: ['poison', 'slow', 'hit', 'mark', 'pull', 'draw', 'spend'],
        },
        dealer: {
            ...body,
            team: 'players',
            updateSelf(self) {
                if (self.stacksOf('card') < 5 && self.stacksOf('shuffling') === 0)
                    self.give('shuffling');
            },
        },
        monster: body,
        walker: { ...body, think: () => ({ move: { x: 1, y: 0 }, aim: { x: 1000, y: 0 } }) },
        giant: { ...body, heavy: true },
    },
    buffs: {
        poison: {
            seconds: 2,
            maxStacks: 2,
            wear: 10,
            onHit: (ctx, { source }) => ctx.heal(source, 3),
        },
        slow: { seconds: 1, moveFactor: 0.5 },
        card: { maxStacks: 5 },
        shuffling: { seconds: 0.5, onEnd: (self) => self.give('card') },
    },
    skills: {
        poison: {
            ...basics,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.give(target, 'poison');
            },
        },
        slow: {
            ...basics,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.give(target, 'slow');
            },
        },
        hit: {
            ...basics,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 1);
            },
        },
        mark: {
            ...basics,
            async execute(ctx) {
                const [target] = ctx.targets();
                if (!target) return;
                await ctx.untilDeath(target, 1);
                ctx.explode(target, 3, 20);
            },
        },
        pull: {
            ...basics,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.drag(target, ctx.user.position, 0.2);
            },
        },
        draw: { ...basics, changeSelf: (self) => self.give('card', 2) },
        spend: {
            ...basics,
            canUse: (self) => self.stacksOf('card') > 0,
            changeSelf: (self) => self.take('card'),
            execute(ctx) {
                const { card = 0 } = ctx.stacks;
                for (const target of ctx.targets()) ctx.damage(target, card);
            },
        },
    },
};

function setup() {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const add = (kind: string, x: number, y = 0) => spawnActor(world, content, kind, { x, y });
    const hero = add('hero', 0);
    const run = async (seconds: number, input?: Partial<ActorInput>) => {
        for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) {
            const full = { move: still, aim: { x: 10, y: 0 }, ...input };
            await simulation.step(new Map([[hero.id, full]]));
        }
    };
    /** Uses a skill once, by its name. */
    const use = async (skill: string) => {
        const slot = content.actors.hero?.skills.indexOf(skill) ?? -1;
        await run(1 / TICK_RATE, { skill: slot });
        await run(0.1);
    };
    return { world, hero, add, run, use };
}

describe('buffs', () => {
    it('wear down health until they end, and more so with every stack', async () => {
        const { add, run, use } = setup();
        const monster = add('monster', 2);
        await use('poison');
        await run(3);
        expect(100 - monster.health).toBeGreaterThanOrEqual(17.5);
        expect(100 - monster.health).toBeLessThanOrEqual(22.5);
        expect(monster.buffs).toEqual({});

        monster.health = 100;
        for (let i = 0; i < 3; i++) await use('poison');
        expect(monster.buffs.poison?.stacks).toBe(2);
        await run(3);
        expect(100 - monster.health).toBeGreaterThan(38);
    });

    it('can kill, and do not outlive whoever has them', async () => {
        const { world, add, run, use } = setup();
        const monster = add('monster', 2);
        monster.health = 5;
        await use('poison');
        await run(1);
        expect(monster.health).toBe(0);
        expect(monster.buffs).toEqual({});
        expect(world.actors).not.toContain(monster);
    });

    it('react to hits, also deadly ones, but not to lasting damage', async () => {
        const { hero, add, run, use } = setup();
        const monster = add('monster', 2);
        hero.health = 50;
        await use('poison');
        await run(0.5);
        expect(hero.health).toBe(50);
        await use('hit');
        expect(hero.health).toBe(53);
        monster.health = 0.5;
        await use('hit');
        expect(monster.health).toBe(0);
        expect(hero.health).toBe(56);
    });

    it('slow down', async () => {
        const { add, run, use } = setup();
        const [slowed, free] = [add('walker', 1), add('walker', 1, 10)];
        await use('slow');
        const start = slowed.position.x;
        const freeStart = free.position.x;
        await run(0.5);
        expect((slowed.position.x - start) / (free.position.x - freeStart)).toBeCloseTo(0.5);
        await run(1);
        expect(slowed.velocity.x).toBeCloseTo(free.velocity.x);
    });

    it('can do something when they end, again and again', async () => {
        const { world, add, run } = setup();
        const dealer = add('dealer', 20);
        await run(1.1);
        expect(dealer.buffs.card?.stacks).toBe(2);
        await run(4);
        expect(dealer.buffs.card?.stacks).toBe(5);
        expect(dealer.buffs).not.toHaveProperty('shuffling');
        expect(world.actors).toContain(dealer);
    });
});

describe('skills', () => {
    it('use up buffs, and cannot be used without them', async () => {
        const { hero, add, use } = setup();
        const monster = add('monster', 2);
        await use('spend');
        expect(monster.health).toBe(100);
        await use('draw');
        await use('draw');
        expect(hero.buffs.card?.stacks).toBe(4);
        await use('spend');
        expect(monster.health).toBe(96);
        expect(hero.buffs).toEqual({});
        await use('spend');
        expect(monster.health).toBe(96);
    });

    it.each([
        ['as soon as it dies', 0.3],
        ['after a while if it lives', 1.2],
    ])('can wait for a death, and go on %s', async (_name, seconds) => {
        const { add, run, use } = setup();
        const marked = add('monster', 2);
        const neighbour = add('monster', 5);
        await use('mark');
        expect(neighbour.health).toBe(100);
        if (seconds < 1) {
            marked.health = 1;
            await use('hit');
            await run(1 / TICK_RATE);
        } else {
            await run(seconds);
            expect(marked.health).toBe(80);
        }
        expect(neighbour.health).toBe(80);
        await run(2);
        expect(neighbour.health).toBe(80);
    });

    it('drag others close, unless they are too heavy', async () => {
        const { add, run, use } = setup();
        const [monster, giant] = [add('monster', 3), add('giant', 0, 3)];
        await use('pull');
        await run(0.3);
        expect(monster.position.x).toBeCloseTo(0.6, 1);
        expect(monster).not.toHaveProperty('drag');
        expect(giant.position).toEqual({ x: 0, y: 3 });
    });
});
