import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { chase, hideBehindFriends, keepDistance } from './ai.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, Traits, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const still = { x: 0, y: 0 };
const body: ActorDef = {
    ...{ team: 'monsters', radius: 0.4, moveSpeed: 5, acceleration: 1000 },
    ...{ maxHealth: 100, skills: [], spreads: true },
};
const bite: SkillDef = {
    ...{ windup: 0.2, recovery: 0.6, moveFactor: 0, area: { range: 1.5, arc: Math.PI * 2 } },
    values: { damage: 5 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage ?? 0);
    },
};
/** Everyone together may offer 10 damage a second as a few, and 20 as a crowd. */
const content: Content = {
    room: { width: 100, height: 100 },
    actors: {
        hero: { ...body, team: 'players', maxHealth: 1e6, spreads: false },
        lure: { ...body, team: 'players', unplayed: true, maxHealth: 1e6, spreads: false },
        biter: { ...body, skills: ['bite'], think: chase },
        smasher: { ...body, skills: ['smash'], think: chase },
        archer: { ...body, skills: ['shoot'], think: keepDistance(5) },
        charger: { ...body, skills: ['bite', 'dash'], think: chase },
        healer: { ...body, skills: ['mend'], think: hideBehindFriends(1) },
        boss: { ...body, title: 'The Boss', skills: ['pound'], think: chase },
        /** Only says that it bites, and not whom. */
        brainless: {
            ...{ ...body, skills: ['bite'] },
            think: () => ({ move: still, aim: { x: 0, y: 0 }, skill: 0 }),
        },
        tyrant: { ...body, title: 'The Tyrant', skills: ['rage'], think: chase },
    },
    buffs: { mended: { seconds: 0.1 }, dazed: { seconds: 1, stuns: true } },
    skills: {
        bite,
        smash: { ...bite, windup: 0.5, values: { damage: 30 } },
        warnedSmash: { ...bite, windup: 0.5, values: { damage: 30 }, isWarned: true },
        shoot: { ...bite, cooldown: 0.5, area: { range: 9, arc: Math.PI * 2 } },
        pound: { ...bite, hitsAllAround: true, recovery: 2, values: { damage: 20 } },
        rage: { ...bite, hitsAllAround: true, values: { damage: 40 } },
        dash: {
            ...{ windup: 0.1, recovery: 0.5, cooldown: 30, moveFactor: 0, leastDistance: 3 },
            area: { range: 8, arc: 1 },
            carries: { by: 'dash', speed: () => 10, steering: 'none' },
            execute() {},
        },
        mend: {
            ...{ windup: 0.1, recovery: 0.1, cooldown: 0.3, moveFactor: 1 },
            area: { range: 8, arc: Math.PI * 2 },
            execute(ctx) {
                for (const friend of ctx.friends(ctx.user.position, 8)) ctx.give(friend, 'mended');
            },
        },
    },
    auction: {
        getTypicalHealth: () => 100,
        perSecond: { few: 0.1, many: 0.2 },
        enemies: { few: 2, many: 12 },
        savedSeconds: 0.5,
        longestPause: 2,
        warnedCost: 0.5,
    },
};

interface Start {
    by: Actor;
    skill: string;
    tick: number;
}

function setUp({ isOff = false, seed = 1 } = {}) {
    const world = createWorld(seed);
    if (isOff) world.auction = 'off';
    const simulation = createSimulation(content, world, strictHost);
    const starts: Start[] = [];
    const dealt = new Map<number, number>();
    const add = (kind: string, position: Vec2, traits: Traits = {}) =>
        spawnActor(world, content, kind, position, traits);
    const heroes = [add('hero', { x: 0, y: 0 })];
    /** A ring of them around a place. */
    const surround = (kind: string, count: number, distance = 6, at: Vec2 = still) =>
        Array.from({ length: count }, (_, index) => {
            const angle = (index / count) * Math.PI * 2;
            const x = at.x + Math.cos(angle) * distance;
            return add(kind, { x, y: at.y + Math.sin(angle) * distance });
        });
    const run = async (seconds: number, onTick?: (tick: number) => void) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            const before = new Map(world.actors.map((actor) => [actor, actor.action]));
            const input = { move: still, aim: { x: 1, y: 0 } };
            const events = await simulation.step(new Map(heroes.map(({ id }) => [id, input])));
            for (const [by, action] of before)
                if (by.action && by.action !== action)
                    starts.push({ by, skill: by.action.skill, tick: world.tick });
            for (const event of events)
                if (event.type === 'hit')
                    dealt.set(event.target, (dealt.get(event.target) ?? 0) + event.amount);
            onTick?.(world.tick);
        }
    };
    const dealtTo = ({ id }: Actor) => dealt.get(id) ?? 0;
    const [hero] = heroes as [Actor];
    return { world, simulation, hero, heroes, starts, add, surround, run, dealtTo };
}

describe('a crowd', () => {
    it('attacks one after another, for as much as the allowance says', async () => {
        const { hero, starts, surround, run, dealtTo } = setUp();
        surround('biter', 12);
        await run(12);
        // 20 a second, of which a little goes by before the first gets there.
        expect(dealtTo(hero)).toBeGreaterThan(200);
        expect(dealtTo(hero)).toBeLessThanOrEqual(12 * 20 + 15);
        const ticks = starts.map(({ tick }) => tick);
        expect(starts.length).toBeGreaterThan(40);
        expect(new Set(ticks).size).toBeGreaterThan(ticks.length * 0.8);
    });

    it('attacks all at once without the auction, also when it is turned off in the middle', async () => {
        const off = setUp({ isOff: true });
        off.surround('biter', 12);
        await off.run(5);
        const on = setUp();
        on.surround('biter', 12);
        await on.run(5);
        expect(off.dealtTo(off.hero)).toBeGreaterThan(on.dealtTo(on.hero) * 2);
        const before = on.dealtTo(on.hero);
        on.world.auction = 'off';
        await on.run(5);
        expect(on.dealtTo(on.hero) - before).toBeGreaterThan(before * 2);
    });

    it('gives everyone a turn', async () => {
        const { world, starts, surround, run } = setUp();
        const pack = surround('biter', 12);
        const last = new Map(pack.map((one) => [one, 0]));
        let longest = 0;
        await run(30, (tick) => {
            for (const { by, tick: at } of starts.splice(0)) last.set(by, at);
            for (const at of last.values()) longest = Math.max(longest, tick - at);
        });
        // On average, each has one every three seconds.
        expect(longest / 60).toBeLessThan(9);
        expect(world.actors).toHaveLength(13);
    });

    it('is more dangerous the larger it is, up to a limit', async () => {
        const dealtBy = async (count: number) => {
            const { hero, surround, run, dealtTo } = setUp();
            surround('biter', count, 4);
            await run(10);
            return dealtTo(hero);
        };
        const [some, many, more] = [await dealtBy(6), await dealtBy(12), await dealtBy(18)];
        expect(many).toBeGreaterThan(some * 1.2);
        expect(more).toBeLessThan(many * 1.15);
    });

    it('fights the same way each time from the same start', async () => {
        const play = async (seed: number) => {
            const { starts, surround, run } = setUp({ seed });
            surround('biter', 8);
            await run(5);
            return starts.map(({ by, tick }) => `${by.id} ${tick}`);
        };
        expect(await play(1)).toEqual(await play(1));
        expect(await play(1)).not.toEqual(await play(2));
    });
});

it('leaves a lone enemy as it is', async () => {
    const attacksIn = async (isOff: boolean) => {
        const { starts, add, run } = setUp({ isOff });
        add('biter', { x: 3, y: 0 });
        await run(10);
        return starts.length;
    };
    const [on, off] = [await attacksIn(false), await attacksIn(true)];
    expect(off).toBeGreaterThan(10);
    expect(on).toBeGreaterThanOrEqual(off - 1);
});

it('has an allowance for each player', async () => {
    const { hero, heroes, add, surround, run, dealtTo } = setUp();
    const far = { x: 40, y: 0 };
    const other = add('hero', far);
    heroes.push(other);
    surround('biter', 12);
    surround('biter', 12, 6, far);
    await run(10);
    for (const one of [hero, other]) {
        expect(dealtTo(one)).toBeGreaterThan(160);
        expect(dealtTo(one)).toBeLessThanOrEqual(215);
    }
});

describe('an expensive attack', () => {
    it('gets its turn among cheap ones, and is followed by a pause', async () => {
        const { starts, add, surround, run } = setUp();
        surround('biter', 5, 1.5);
        add('smasher', { x: 0, y: 1.6 });
        await run(20);
        const smashes = starts.filter(({ skill }) => skill === 'smash');
        expect(smashes.length).toBeGreaterThan(2);
        for (const { tick } of smashes) {
            const next = starts.find((start) => start.tick > tick);
            // It costs over two seconds' worth. Whoever was already on their way still attacks.
            if (next && next.tick - tick > 30) expect(next.tick - tick).toBeGreaterThan(60);
        }
    });

    it('is paid for even if whoever began it is killed or stunned', async () => {
        const waitAfter = async (end: 'kill' | 'stun' | 'nothing') => {
            const { world, simulation, hero, starts, add, surround, run } = setUp();
            const smasher = end === 'nothing' ? undefined : add('smasher', { x: 0, y: 1.5 });
            await run(0.2);
            expect(smasher?.action?.executed ?? false).toBe(false);
            expect(starts).toHaveLength(smasher ? 1 : 0);
            if (smasher && end === 'kill') simulation.interventions.kill(smasher, hero);
            else if (smasher) {
                smasher.action = null;
                smasher.buffs = { dazed: { stacks: 1, ticksLeft: 1e6, source: 0 } };
            }
            surround('biter', 2, 1.4);
            const from = world.tick;
            await run(3);
            const next = starts.find(({ skill }) => skill === 'bite');
            return ((next?.tick ?? Infinity) - from) / 60;
        };
        expect(await waitAfter('nothing')).toBeLessThan(0.3);
        // Three seconds' worth, so it takes until the longest pause is over.
        expect(await waitAfter('kill')).toBeGreaterThan(1.7);
        expect(await waitAfter('stun')).toBeGreaterThan(1.7);
    });
});

describe('a boss', () => {
    it('never waits, and is paid for, so the others attack in its pauses', async () => {
        const timesOf = async (others: number, isOff = false) => {
            const { starts, add, surround, run } = setUp({ isOff });
            add('boss', { x: 1.2, y: 0 });
            surround('biter', others, 2);
            await run(15);
            const of = (wanted: string) => starts.filter(({ skill }) => skill === wanted);
            return { pounds: of('pound'), bites: of('bite') };
        };
        const alone = await timesOf(0, true);
        const crowded = await timesOf(6);
        expect(crowded.pounds.map(({ tick }) => tick)).toEqual(
            alone.pounds.map(({ tick }) => tick),
        );
        expect(crowded.bites.length).toBeGreaterThan(3);
        const inSwing = crowded.bites.filter(({ tick }) =>
            crowded.pounds.some((pound) => tick > pound.tick + 1 && tick < pound.tick + 30),
        );
        expect(inSwing.length).toBeLessThan(crowded.bites.length * 0.2);
    });

    it('leaves others a turn now and then, however busy it is', async () => {
        const { starts, add, surround, run } = setUp();
        add('tyrant', { x: 1.2, y: 0 });
        surround('biter', 4, 2);
        await run(20);
        const bites = starts.filter(({ skill }) => skill === 'bite');
        expect(bites.length).toBeGreaterThanOrEqual(6);
        expect(bites.length).toBeLessThanOrEqual(11);
    });
});

it('takes what a boss does all around from everyone it reaches', async () => {
    const firstBite = async (isNear: boolean) => {
        const { heroes, starts, add, surround, run } = setUp();
        const at = { x: isNear ? 2.4 : 30, y: 0 };
        heroes.push(add('hero', at));
        add('boss', { x: 1.1, y: 0 });
        await run(0.1);
        const from = starts[0]?.tick ?? 0;
        const [biter] = surround('biter', 1, 1.2, at);
        await run(3);
        return ((starts.find(({ by }) => by === biter)?.tick ?? Infinity) - from) / 60;
    };
    expect(await firstBite(false)).toBeLessThan(0.3);
    expect(await firstBite(true)).toBeGreaterThan(1);
});

it('lets nobody around it, whatever makes them attack', async () => {
    const dealtBy = async (isOff: boolean) => {
        const { hero, surround, run, dealtTo } = setUp({ isOff });
        surround('brainless', 12, 1.2);
        await run(5);
        return dealtTo(hero);
    };
    expect(await dealtBy(false)).toBeLessThanOrEqual(5 * 20 + 15);
    expect(await dealtBy(true)).toBeGreaterThan(200);
});

it('has those who wake together set off one after another, within half a second', async () => {
    const { surround, run } = setUp();
    const pack = surround('biter', 6, 9);
    for (const one of pack) one.asleep = true;
    const setOff = new Map<Actor, number>();
    await run(1, (tick) => {
        for (const one of pack)
            if (!setOff.has(one) && Math.hypot(one.velocity.x, one.velocity.y) > 0.1)
                setOff.set(one, tick);
    });
    const ticks = [...setOff.values()].sort((a, b) => a - b);
    expect(ticks).toHaveLength(6);
    expect(new Set(ticks).size).toBe(6);
    expect(ticks.at(-1)! - ticks[0]!).toBeLessThanOrEqual(30);
    expect(ticks[0]).toBeLessThanOrEqual(3);
});

describe('what is no attack on a player', () => {
    it('is free, such as helping friends', async () => {
        const mendsWith = async (isOff: boolean) => {
            const { starts, add, surround, run } = setUp({ isOff });
            surround('biter', 8, 2);
            add('healer', { x: 4, y: 0 });
            await run(6);
            return starts.filter(({ skill }) => skill === 'mend').length;
        };
        expect(await mendsWith(false)).toBeGreaterThan(8);
        expect(await mendsWith(false)).toBeGreaterThanOrEqual((await mendsWith(true)) - 2);
    });

    it('is free, such as attacks on a decoy', async () => {
        const { add, surround, run, dealtTo } = setUp();
        const spot = { x: 30, y: 0 };
        const lure = add('lure', spot);
        surround('biter', 8, 1.2, spot);
        await run(5);
        // Everyone all the time.
        expect(dealtTo(lure)).toBeGreaterThan(200);
    });
});

it('counts a charge and the attack that it ends in as one', async () => {
    const { starts, surround, run } = setUp();
    surround('charger', 8, 6);
    await run(3);
    const dashes = starts.filter(({ skill }) => skill === 'dash');
    expect(dashes.length).toBeGreaterThan(3);
    for (const { by, tick } of dashes) {
        const next = starts.find((start) => start.by === by && start.tick > tick);
        if (tick < 60) expect((next?.tick ?? Infinity) - tick).toBeLessThan(60);
    }
    // Not all in the same moment.
    const first = Math.min(...dashes.map(({ tick }) => tick));
    expect(dashes.filter(({ tick }) => tick < first + 6).length).toBeLessThan(4);
});

describe('those who wait', () => {
    /** How long anyone stood still at most, in seconds, how often they turned around, and how far away they were. */
    const watch = async (kind: string, count: number, room = content.room) => {
        const world = createWorld(1);
        const small = { ...content, room };
        const simulation = createSimulation(small, world, strictHost);
        const hero = spawnActor(world, small, 'hero', { x: 0, y: 0 });
        const pack = Array.from({ length: count }, (_, index) =>
            spawnActor(world, small, kind, { x: 5 * Math.cos(index), y: 5 * Math.sin(index) }),
        );
        const stood = new Map(pack.map((one) => [one, 0]));
        const reversals = new Map(pack.map((one) => [one, 0]));
        const distances: number[] = [];
        let longest = 0;
        for (let tick = 0; tick < 20 * 60; tick++) {
            const before = new Map(pack.map((one) => [one, { ...one.velocity }]));
            const input = { move: still, aim: { x: 1, y: 0 } };
            await simulation.step(new Map([[hero.id, input]]));
            for (const one of pack) {
                const { x, y } = one.velocity;
                const had = before.get(one) ?? still;
                // Going the other way, at walking pace.
                if (had.x * x + had.y * y < -1) reversals.set(one, reversals.get(one)! + 1);
                const isStanding = !one.action && Math.hypot(x, y) < 0.1;
                stood.set(one, isStanding ? stood.get(one)! + 1 : 0);
                longest = Math.max(longest, stood.get(one)! / 60);
                if (!one.action) distances.push(Math.hypot(one.position.x, one.position.y));
            }
        }
        const mostReversals = Math.max(...reversals.values());
        return { longest, mostReversals, distances };
    };

    it('circle nearby and come and go, without standing for long or trembling', async () => {
        const { longest, mostReversals, distances } = await watch('biter', 12);
        expect(longest).toBeLessThan(2.5);
        // At most one every second.
        expect(mostReversals).toBeLessThan(20);
        const isAway = distances.filter((distance) => distance > 2.5).length / distances.length;
        expect(isAway).toBeGreaterThan(0.3);
        expect(isAway).toBeLessThan(0.9);
        expect(Math.max(...distances.slice(-1000))).toBeLessThan(7);
    });

    it('walk to other spots if they shoot, also with their backs to a wall', async () => {
        for (const room of [content.room, { width: 13, height: 13 }]) {
            const { longest, mostReversals } = await watch('archer', 10, room);
            expect(longest).toBeLessThan(2.5);
            expect(mostReversals).toBeLessThan(20);
        }
    });
});
