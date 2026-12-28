import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getDamageDealt, getMaxHealth, getRadius, getStamina, getTitle } from './actorStats.ts';
import { chase, hideBehindFriends, keepDistance } from './ai.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput, Traits } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const still = { x: 0, y: 0 };
const body: ActorDef = {
    team: 'monsters',
    radius: 0.5,
    moveSpeed: 4,
    acceleration: 1000,
    maxHealth: 100,
    skills: [],
};
const basics: SkillDef = {
    windup: 0.2,
    recovery: 0.2,
    moveFactor: 0,
    area: { range: 2, arc: Math.PI * 2 },
    execute() {},
};
const bite: SkillDef = {
    ...basics,
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, 10);
    },
};

/** Which it walks on after. */
const snap: SkillDef = { ...bite, recovery: 1, moveFactor: 0.5 };

const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', moveSpeed: 8, skills: ['swat', 'shove', 'jolt'] },
        biter: { ...body, skills: ['bite'], think: chase },
        turner: { ...body, skills: ['bite'], think: chase, turnSpeed: Math.PI },
        heeler: { ...body, skills: ['snap'], think: chase, turnSpeed: Math.PI },
        stomper: { ...body, skills: ['stomp'], think: chase, turnSpeed: Math.PI },
        statue: body,
        archer: { ...body, skills: ['shoot'], think: keepDistance(5) },
        healer: { ...body, skills: ['mend'], think: hideBehindFriends(2) },
        chief: { ...body, title: 'The Chief' },
    },
    buffs: {
        large: { healthAdded: 50, healthFactor: 2, size: 1.5, damageDealt: 2, titled: true },
        quick: { maxStacks: 5, skillSpeed: 2, moveFactor: 1.5 },
        firm: { heavy: true, stamina: { amount: 10, regainedPerSecond: 0, broken: 'dazed' } },
        dazed: { seconds: 1, stuns: true },
        explosive: { castsOnDeath: 'boom' },
        dividing: { castsOnDeath: 'divide' },
        stormy: { casts: { skill: 'zap', every: 0.5 } },
        angry: {
            react: {
                hitTaken(ctx) {
                    if (ctx.healthLeft < 0.5) ctx.give(ctx.self, 'quick', 2);
                },
            },
        },
        mended: { seconds: 1 },
    },
    skills: {
        bite,
        snap,
        swat: {
            ...bite,
            windup: 0,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 60);
            },
        },
        shove: {
            ...basics,
            windup: 0,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.push(target, { x: 6, y: 0 }, 0.1);
            },
        },
        stomp: { ...bite, hitsAllAround: true },
        // A push that takes no time, and one that takes less than none.
        jolt: {
            ...basics,
            windup: 0,
            execute(ctx) {
                const [first, second] = ctx.targets().sort((a, b) => a.position.x - b.position.x);
                if (first) ctx.push(first, { x: 3, y: 0 }, 0);
                if (second) ctx.push(second, { x: 0, y: 2 }, -1);
            },
        },
        shoot: { ...bite, cooldown: 1.5, area: { range: 10, arc: 1 } },
        mend: {
            ...basics,
            cooldown: 1,
            area: { range: 8, arc: Math.PI * 2 },
            execute(ctx) {
                for (const friend of ctx.friends(ctx.user.position, 8)) ctx.give(friend, 'mended');
            },
        },
        boom: {
            ...basics,
            outlivesUser: true,
            async execute(ctx) {
                const spot = { ...ctx.user.position };
                await ctx.telegraph(spot, 3, 0.5);
                ctx.explode(spot, 3, 40);
            },
        },
        divide: {
            ...basics,
            outlivesUser: true,
            execute(ctx) {
                const { kind, position } = ctx.user;
                const buffs = { quick: ctx.stacks.quick ?? 0 };
                for (const x of [-1, 1])
                    ctx.summon(kind, { x: position.x + x, y: position.y }, { buffs });
            },
        },
        zap: {
            ...basics,
            execute: (ctx) => ctx.show({ x: ctx.random(), y: ctx.random() }, 1),
        },
    },
};

function setup() {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const events: SimEvent[] = [];
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.health = 1000;
    const add = (kind: string, x: number, traits: Traits = {}) =>
        spawnActor(world, content, kind, { x, y: 0 }, traits);
    const run = async (seconds: number, input: Partial<ActorInput> = {}) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            const wanted = { move: still, aim: { x: 100, y: 0 }, ...input };
            events.push(...(await simulation.step(new Map([[hero.id, wanted]]))));
        }
    };
    const count = (type: SimEvent['type']) => events.filter((event) => event.type === type).length;
    return { world, hero, add, run, events, count };
}
const distance = (a: Actor, b: Actor) =>
    Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);

describe('what makes a monster special', () => {
    it('changes its health, size, damage and name', async () => {
        const { hero, add, run } = setup();
        const plain = add('biter', 20);
        const large = add('biter', 1, { buffs: { large: 1 }, label: 'Big Bob' });
        expect([plain.health, large.health]).toEqual([100, 300]);
        expect(getMaxHealth(content, large)).toBe(300);
        expect(getRadius(content, large)).toBe(0.75);
        expect(getDamageDealt(content, large)).toBe(2);
        expect([plain, large].map((one) => getTitle(content, one))).toEqual([undefined, 'Big Bob']);
        expect(getTitle(content, add('chief', 25))).toBe('The Chief');
        await run(0.25);
        expect(hero.health).toBe(980);
    });

    it('makes it use skills faster, once for every stack', async () => {
        const bitesIn = async (quick: number) => {
            const { add, run, count } = setup();
            add('biter', 1, { buffs: { quick } });
            await run(4);
            return count('hit');
        };
        const [slow, fast, faster] = [await bitesIn(0), await bitesIn(1), await bitesIn(2)];
        expect(slow).toBe(10);
        expect(fast).toBe(20);
        expect(faster).toBe(40);
    });

    it('makes it heavy, so pushes only move it half as far until it breaks', async () => {
        const { add, run } = setup();
        const firm = add('statue', 1.5, { buffs: { firm: 1 } });
        expect(getStamina(content, firm)?.amount).toBe(10);
        await run(1 / 60, { skill: 1 });
        await run(0.5);
        expect(firm.position.x).toBeCloseTo(4.5);
        expect(firm.stamina).toBe(4);
        firm.position.x = 1.5;
        await run(1 / 60, { skill: 1 });
        expect(firm.buffs).toHaveProperty('dazed');
    });

    it('moves it all the way at once when a push takes no time', async () => {
        const { add, run } = setup();
        const near = add('statue', 1);
        const far = add('statue', 1.8);
        await run(1 / 60, { skill: 2 });
        await run(1 / 60);
        expect(near.position.x).toBeCloseTo(4);
        expect(far.position.x).toBeCloseTo(1.8);
        expect(far.position.y).toBeCloseTo(2);
        expect([near.drag, far.drag]).toEqual([undefined, undefined]);
    });

    it('reacts to how much health is left', async () => {
        const { add, run } = setup();
        const angry = add('statue', 1, { buffs: { angry: 1, large: 1 } });
        const swat = async () => {
            await run(1 / 60, { skill: 0 });
            await run(0.3);
        };
        await swat();
        await swat();
        expect(angry.health).toBe(180);
        expect(angry.buffs).not.toHaveProperty('quick');
        await swat();
        expect(angry.health).toBe(120);
        expect(angry.buffs.quick?.stacks).toBe(2);
    });
});

describe('skills that a buff sets off', () => {
    it('go on after the death that caused them, and can be dodged', async () => {
        for (const stays of [true, false]) {
            const { world, hero, add, run, count } = setup();
            const bomb = add('statue', 1, { buffs: { explosive: 1 } });
            bomb.health = 1;
            await run(1 / 60, { skill: 0 });
            expect(world.actors).not.toContain(bomb);
            expect(count('telegraph')).toBe(1);
            await run(0.8, stays ? {} : { move: { x: -1, y: 0 } });
            expect(count('explosion')).toBe(1);
            expect(hero.health).toBe(stays ? 960 : 1000);
        }
    });

    it('can add others, and know what their user had', async () => {
        const { world, add, run } = setup();
        add('statue', 1, { buffs: { dividing: 1, quick: 3 } }).health = 1;
        await run(1 / 60, { skill: 0 });
        const parts = world.actors.filter(({ kind }) => kind === 'statue');
        expect(parts.map(({ position, buffs }) => [position.x, buffs.quick?.stacks])).toEqual([
            [0, 3],
            [2, 3],
        ]);
        expect(parts.every(({ buffs }) => !('dividing' in buffs))).toBe(true);
    });

    it('happen regularly, but not while asleep or stunned', async () => {
        const { add, run, events, count } = setup();
        const stormy = add('statue', 10, { buffs: { stormy: 1 } });
        await run(2);
        expect(count('explosion')).toBe(4);
        const spots = events.flatMap((event) =>
            event.type === 'explosion' ? [`${event.position.x} ${event.position.y}`] : [],
        );
        expect(new Set(spots).size).toBe(4);
        stormy.buffs = { ...stormy.buffs, dazed: { stacks: 1, ticksLeft: 1e6, source: 0 } };
        await run(2);
        expect(count('explosion')).toBe(4);
        const sleeper = add('statue', 25, { buffs: { stormy: 1 } });
        sleeper.asleep = true;
        await run(1);
        expect(count('explosion')).toBe(4);
    });
});

describe('monsters that stay away', () => {
    it('shoot from afar, and back off from whoever comes close', async () => {
        const { hero, add, run } = setup();
        const archer = add('archer', 20);
        await run(6);
        expect(distance(archer, hero)).toBeGreaterThan(5);
        expect(distance(archer, hero)).toBeLessThan(10.5);
        expect(hero.health).toBeLessThan(1000);
        archer.position = { x: 2, y: 0 };
        await run(3);
        expect(distance(archer, hero)).toBeGreaterThan(4.5);
    });

    it('can be caught', async () => {
        const { hero, add, run } = setup();
        const archer = add('archer', 8);
        for (let i = 0; i < 180 && distance(archer, hero) > 1.5; i++)
            await run(1 / 60, { move: { x: 1, y: 0 } });
        expect(distance(archer, hero)).toBeLessThanOrEqual(1.5);
    });

    it('hide behind their friends and help them, or flee if they have none', async () => {
        const { hero, add, run } = setup();
        const healer = add('healer', 3);
        const guard = add('statue', 8);
        await run(3);
        expect(healer.position.x).toBeGreaterThan(guard.position.x + 1.5);
        expect(guard.buffs).toHaveProperty('mended');
        guard.health = 0;
        await run(2);
        expect(distance(healer, hero)).toBeGreaterThan(11);
    });
});

describe('a monster that turns', () => {
    const facingOf = (actor: Actor) =>
        Math.abs(Math.atan2(Math.sin(actor.facing), Math.cos(actor.facing)));

    it('comes round at its own speed, and only attacks once it faces its target', async () => {
        const { add, run, count } = setup();
        const turner = add('turner', 1);
        turner.facing = 0;
        await run(0.5);
        expect(facingOf(turner)).toBeCloseTo(Math.PI / 2, 1);
        expect(turner.action).toBeNull();
        // Half a turn takes a second, and the bite another 0.2 seconds after it starts.
        await run(0.5);
        expect(count('hit')).toBe(0);
        await run(0.3);
        expect(count('hit')).toBe(1);
    });

    it('keeps facing the same way until its attack is over, so stepping behind it buys a moment', async () => {
        const { hero, add, run, count } = setup();
        const turner = add('turner', 1);
        turner.facing = Math.PI;
        await run(0.25);
        expect(count('hit')).toBe(1);
        hero.position = { x: 2, y: 0 };
        await run(0.1);
        expect(turner.action).not.toBeNull();
        expect(facingOf(turner)).toBeCloseTo(Math.PI);
        await run(0.8);
        expect(count('hit')).toBe(1);
        await run(0.5);
        expect(count('hit')).toBe(2);
    });

    it('turns along while it walks on after an attack, rather than sliding', async () => {
        const { hero, add, run, count } = setup();
        const heeler = add('heeler', 1);
        heeler.facing = Math.PI;
        await run(0.25);
        expect(count('hit')).toBe(1);
        hero.position = { x: 1, y: 6 };
        await run(0.6);
        expect(heeler.action).not.toBeNull();
        const { x, y } = heeler.velocity;
        expect(Math.hypot(x, y)).toBeGreaterThan(0.5);
        expect(heeler.facing).toBeCloseTo(Math.atan2(y, x), 1);
    });

    it('hits all around it without turning first, when its skill does', async () => {
        const { add, run, count } = setup();
        const stomper = add('stomper', 1);
        stomper.facing = 0;
        // The hero is behind it, and the stomp takes 0.2 seconds.
        await run(0.25);
        expect(count('hit')).toBe(1);
        expect(facingOf(stomper)).toBeLessThan(0.2);
    });
});
