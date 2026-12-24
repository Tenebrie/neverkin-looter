import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { giveBuff, takeBuff, updateBuffs } from './buffs.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import { createSimulation } from './simulation.ts';
import { getCharges } from './skills.ts';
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
            skills: [
                ...['poison', 'slow', 'hit', 'mark', 'pull', 'draw', 'spend'],
                ...['shove', 'nudge', 'pin', 'mend', 'dart', 'jab', 'gallop', 'locked', 'follower'],
                'cutShort',
            ],
            onHurt: (ctx) => ctx.give('pain'),
            onFriendHurt: (ctx) => ctx.give('worry', 2),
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
        slider: { ...body, acceleration: 40 },
        giant: {
            ...body,
            heavy: true,
            stamina: { amount: 10, regainedPerSecond: 1, broken: 'broken' },
            think: () => ({ move: { x: 0, y: 1 }, aim: { x: 0, y: 1000 } }),
        },
        winder: {
            ...body,
            skills: ['slam'],
            think: () => ({ move: still, aim: still, skill: 0 }),
        },
    },
    buffs: {
        poison: {
            seconds: 2,
            maxStacks: 2,
            wear: 10,
            onHit: (ctx, { source }) => ctx.heal(source, 3),
        },
        slow: { seconds: 1, moveFactor: 0.5 },
        pinned: { seconds: 5, moveFactor: 0.2, tether: 1 },
        mending: { seconds: 2 },
        beat: { seconds: 0.5, maxStacks: 2 },
        broken: { seconds: 1, stuns: true, damageTaken: 2 },
        pain: { maxStacks: 100 },
        worry: { maxStacks: 100 },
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
        shove: {
            ...basics,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.push(target, { x: 4, y: 0 }, 0.2);
            },
        },
        nudge: {
            ...basics,
            execute(ctx) {
                for (const target of ctx.targets())
                    ctx.push(target, { x: 0.5, y: 0 }, 0.1, { interrupts: false });
            },
        },
        pin: {
            ...basics,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.give(target, 'pinned');
            },
        },
        mend: {
            ...basics,
            execute(ctx) {
                for (const friend of ctx.friends(ctx.aim, 3))
                    ctx.give(friend, 'mending', { healing: 20 });
            },
        },
        dart: { ...basics, cooldown: { seconds: 1, charges: 3 } },
        cutShort: {
            ...basics,
            cooldown: { seconds: 1, charges: 3 },
            execute: (ctx) => ctx.endUse(),
        },
        jab: {
            ...basics,
            followUp: { skill: 'finisher', buff: 'beat', stacks: 2 },
            changeSelf: (self) => self.give('beat'),
        },
        gallop: {
            ...basics,
            carries: { by: 'dash', speed: () => 10, steering: { by: 'aim', speed: 100 } },
            channel: {
                every: 0.1,
                pay(self) {
                    const canPay = self.stacksOf('card') > 0;
                    self.take('card', 1);
                    return canPay;
                },
            },
        },
        locked: { ...basics, windup: 0.2 },
        follower: { ...basics, windup: 0.2, followsAim: true },
        finisher: { ...basics, changeSelf: (self) => self.take('beat') },
        slam: {
            ...basics,
            windup: 0.5,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 5);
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

    it('drag others close', async () => {
        const { add, run, use } = setup();
        const monster = add('monster', 3);
        await use('pull');
        await run(0.3);
        expect(monster.position.x).toBeCloseTo(0.6, 1);
        expect(monster).not.toHaveProperty('drag');
    });
});

describe('pushes', () => {
    it('move others, and interrupt what they were about to do', async () => {
        const { hero, add, run, use } = setup();
        const winder = add('winder', 2);
        await run(0.3);
        expect(winder.action).not.toBeNull();
        await use('shove');
        await run(0.1);
        expect(winder.position.x).toBeCloseTo(6, 1);
        expect(hero.health).toBe(100);
    });

    it('end where they should, also for someone who brakes slowly', async () => {
        const { add, run, use } = setup();
        const slider = add('slider', 2);
        await use('shove');
        await run(0.5);
        expect(slider.position.x).toBeCloseTo(6);
    });

    it('can leave attacks alone', async () => {
        const { hero, add, run, use } = setup();
        const winder = add('winder', 2);
        await run(0.3);
        await use('nudge');
        expect(winder.position.x).toBeCloseTo(2.5);
        await run(0.2);
        expect(hero.health).toBe(95);
    });

    it('break someone heavy, who then stops and takes more damage', async () => {
        const { add, run, use } = setup();
        const giant = add('giant', 2);
        for (let i = 0; i < 2; i++) {
            giant.position = { x: 2, y: 0 };
            await use('shove');
            await run(0.1);
            // Half as far as anyone else.
            expect(giant.position.x).toBeCloseTo(4);
        }
        giant.position = { x: 2, y: 0 };
        expect(giant.buffs).toEqual({});
        expect(giant.stamina).toBeGreaterThan(2);
        expect(giant.stamina).toBeLessThan(3);

        await use('shove');
        expect(giant.buffs).toHaveProperty('broken');
        expect(giant).not.toHaveProperty('stamina');
        const { health } = giant;
        await use('hit');
        expect(health - giant.health).toBe(2);
        const { y } = giant.position;
        await run(0.3);
        expect(giant.position.y).toBe(y);
        await run(1);
        expect(giant.position.y).toBeGreaterThan(y + 1);
    });

    it('do not break anyone who gets enough rest', async () => {
        const { add, run, use } = setup();
        const giant = add('giant', 2);
        await use('shove');
        await run(5);
        expect(giant).not.toHaveProperty('stamina');
    });
});

it('a pin holds until its owner gets away from it', async () => {
    const { add, run, use } = setup();
    const walker = add('walker', 1);
    await use('pin');
    await run(0.3);
    expect(walker.buffs).toHaveProperty('pinned');
    await run(1.2);
    expect(walker.buffs).not.toHaveProperty('pinned');
    expect(walker.velocity.x).toBeCloseTo(6);
});

it('keeps the strongest of a buff whose stacks are its strength, whoever gives it', () => {
    const shielding: Content = {
        ...content,
        buffs: {
            shielded: { seconds: 5, maxStacks: 1000, strongestStays: true, stats: { barrier: 1 } },
        },
    };
    const hero = spawnActor(createWorld(1), content, 'hero', { x: 0, y: 0 });
    const give = (stacks: number, source: number) =>
        giveBuff(shielding, hero, 'shielded', source, { stacks });
    const age = () => (hero.buffs.shielded!.ticksLeft -= 60);
    give(100, 1);
    age();
    give(20, 2);
    expect(hero.buffs.shielded).toEqual({ stacks: 100, ticksLeft: 240, source: 1 });
    // One as strong lets the time start over, and a stronger one takes its place.
    give(100, 2);
    expect(hero.buffs.shielded).toEqual({ stacks: 100, ticksLeft: 300, source: 2 });
    give(150, 3);
    expect(hero.buffs.shielded).toEqual({ stacks: 150, ticksLeft: 300, source: 3 });
    // What a hit took from it is filled up by what another brings, and never above all of it.
    hero.barrier = { left: 10, since: 0 };
    give(20, 1);
    expect(hero.barrier.left).toBe(30);
    give(150, 1);
    expect(hero.barrier.left).toBe(150);
});

it('ends stacks one after another where each lasts on its own, and takes the oldest first', () => {
    const buffs = { quick: { seconds: 1, maxStacks: 10, stacksEndAlone: true } };
    const ending: Content = { ...content, buffs };
    const hero = spawnActor(createWorld(1), content, 'hero', { x: 0, y: 0 });
    const pass = (ticks: number) => {
        for (let tick = 0; tick < ticks; tick++) updateBuffs(ending, hero);
    };
    const stacks = () => hero.buffs.quick?.stacks ?? 0;
    giveBuff(ending, hero, 'quick', hero.id, { stacks: 6 });
    pass(30);
    giveBuff(ending, hero, 'quick', hero.id, { stacks: 7 });
    // Three of the first made room.
    expect(stacks()).toBe(10);
    takeBuff(hero, 'quick', 1);
    pass(30);
    expect(stacks()).toBe(7);
    pass(30);
    expect(stacks()).toBe(0);
});

it('healing over time adds to what is still to come', async () => {
    const { hero, add, run, use } = setup();
    const friend = add('dealer', 10);
    const stranger = add('dealer', -10);
    for (const actor of [hero, friend, stranger]) actor.health = 10;
    await use('mend');
    await run(0.9);
    expect(friend.health).toBeGreaterThan(17);
    expect(friend.health).toBeLessThan(23);
    await use('mend');
    await run(2.5);
    expect(friend.health).toBeCloseTo(50);
    expect(stranger.health).toBe(10);
});

it('charges are used one after another, and come back one by one', async () => {
    const { hero, run } = setup();
    const slot = content.actors.hero?.skills.indexOf('dart') ?? -1;
    let used = 0;
    const count = async (seconds: number) => {
        for (let i = 0; i < seconds * TICK_RATE; i++) {
            const before = hero.luck;
            await run(1 / TICK_RATE, { skill: slot });
            if (hero.luck !== before) used++;
        }
    };
    await count(0.8);
    expect(used).toBe(3);
    await count(0.5);
    expect(used).toBe(4);
    await count(1);
    expect(used).toBe(5);
});

it('a skill turns into its follow-up when that is due', async () => {
    const { hero, run } = setup();
    const slot = content.actors.hero?.skills.indexOf('jab') ?? -1;
    const jab = async () => {
        await run(1 / TICK_RATE, { skill: slot });
        const used = hero.action?.skill;
        await run(0.1);
        return used;
    };
    const used = [await jab(), await jab(), await jab(), await jab()];
    expect(used).toEqual(['jab', 'jab', 'finisher', 'jab']);
    await jab();
    // Too slow, so it starts over.
    await run(0.6);
    expect(await jab()).toBe('jab');
});

it.each([
    { skill: 'locked', facing: 0 },
    { skill: 'follower', facing: Math.PI / 2 },
])('$skill: only some skills follow the aim until they take effect', async ({ skill, facing }) => {
    const { hero, run } = setup();
    const slot = content.actors.hero?.skills.indexOf(skill) ?? -1;
    await run(1 / TICK_RATE, { skill: slot });
    const up = { x: 0, y: 10 };
    await run(0.1, { aim: up });
    expect(hero.action?.executed).toBe(false);
    expect(hero.facing).toBeCloseTo(facing);
    expect(hero.action?.aim).toEqual(facing === 0 ? { x: 10, y: 0 } : up);
    // Aiming at her own feet, as in a menu, has no direction.
    await run(1 / TICK_RATE, { aim: { ...hero.position } });
    expect(hero.facing).toBeCloseTo(facing);
    expect(hero.action?.aim).not.toEqual(hero.position);
});

describe('channels', () => {
    const slot = content.actors.hero?.skills.indexOf('gallop') ?? -1;
    /** Holds on for this long, and returns for how many seconds it was in use. */
    const hold = async (seconds: number, cards: number) => {
        const { hero, run } = setup();
        if (cards > 0) giveBuff(content, hero, 'card', hero.id, { stacks: cards });
        let ticks = 0;
        await run(1 / TICK_RATE, { skill: slot });
        while (hero.action && ticks < 600) {
            ticks++;
            await run(1 / TICK_RATE, ticks < seconds * TICK_RATE ? { skill: slot } : {});
        }
        return { used: ticks / TICK_RATE, left: hero.buffs.card?.stacks ?? 0, hero };
    };

    it('last for at least their recovery, which costs nothing extra', async () => {
        const { used, left } = await hold(0, 5);
        expect(used).toBeCloseTo(0.1, 1);
        expect(left).toBe(5);
    });

    it('go on while they are held', async () => {
        const { used, left } = await hold(0.35, 5);
        expect(used).toBeCloseTo(0.35, 1);
        expect(left).toBe(2);
    });

    it('end when their user can no longer pay', async () => {
        const { used, left } = await hold(5, 4);
        expect(used).toBeCloseTo(0.5, 1);
        expect(left).toBe(0);
    });

    it('can follow the aim', async () => {
        const { hero, run } = setup();
        giveBuff(content, hero, 'card', hero.id, { stacks: 5 });
        await run(0.1, { skill: slot });
        await run(0.3, { skill: slot, aim: { x: hero.position.x, y: 1000 } });
        expect(hero.position.y).toBeGreaterThan(2);
    });
});

it('actors notice when they or a friend are hurt', async () => {
    const { hero, add, run } = setup();
    const friend = add('hero', 3);
    add('winder', -3);
    await run(0.8);
    expect(hero.health).toBe(95);
    expect(hero.buffs.pain?.stacks).toBe(1);
    expect(hero.buffs).not.toHaveProperty('worry');
    expect(friend.buffs.worry?.stacks).toBe(2);
});

it('charges that are spent stay spent when a skill ends itself early', async () => {
    const { hero, use } = setup();
    for (let i = 0; i < 2; i++) await use('cutShort');
    expect(getCharges(content, hero, 'cutShort')).toBe(1);
});
