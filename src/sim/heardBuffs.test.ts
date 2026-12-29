import { describe, expect, it } from 'vitest';
import { getCooldownRate, getMoveFactor, getSkillSpeed } from './actorStats.ts';
import { changeSelf, giveBuff, takeBuff, updateBuffs } from './buffs.ts';
import type { Content } from './content.ts';
import { asHeard, changeForBoth, hearNews, settleNews } from './heardBuffs.ts';
import { settleLostAffixes } from './lostAffixes.ts';
import { followMount } from './riding.ts';
import { strictHost } from '../../tests/support/host.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput, World } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, moveSpeed: 6, acceleration: 1000, maxHealth: 100 };
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', skills: ['jab', 'pour', 'poke'] },
        rat: {
            ...body,
            team: 'monsters',
            skills: [],
            think: () => ({ move: { x: 1, y: 0 }, aim: { x: 99, y: 0 } }),
        },
    },
    skills: {
        jab: {
            ...{ windup: 0.5, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 } },
            execute() {},
        },
        // Costs sap, for as long as it goes on.
        pour: {
            ...{ windup: 0.1, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 } },
            canUse: (self) => self.stacksOf('sap') >= 10,
            changeSelf: (self) => self.take('sap', 10),
            channel: {
                every: 1 / 60,
                pay(self) {
                    if (self.stacksOf('sap') < 3) return false;
                    self.take('sap', 3);
                    return true;
                },
            },
            execute() {},
        },
        poke: {
            ...{ windup: 0.1, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 } },
            followUp: { skill: 'jab', buff: 'ripe', stacks: 1 },
            execute() {},
        },
    },
    buffs: {
        slowed: { seconds: 5, moveFactor: 0.5, skillSpeed: 0.5 },
        sap: { maxStacks: 20 },
        ripe: {},
        hurried: { seconds: 0.1, maxStacks: 5, moveFactor: 2 },
        eager: { seconds: 5, stats: { tempo: 100 } },
        bound: { seconds: 5, moveFactor: 0, holds: true },
        stunned: { seconds: 5, stuns: true },
        // Also slows, as one could be made that does both.
        frozen: { seconds: 5, stuns: true, moveFactor: 0.5, skillSpeed: 0.5 },
    },
};

/** In ticks. */
const HALF_A_SECOND = 30;

/** Someone with a client, and so whose news are kept. */
function createInformed(): { world: World; hero: Actor; end: () => void } {
    const world = createWorld();
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.news = [];
    world.tick = 10;
    return { world, hero, end: () => settleNews(world.actors, world.tick++, HALF_A_SECOND) };
}

describe('the pace of someone whom a client predicts', () => {
    it('goes by a buff once they have heard of it, and no sooner', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'slowed', 0);
        expect(hero.buffs['slowed']).toBeDefined();
        expect([
            getMoveFactor(content, hero, 'heard'),
            getSkillSpeed(content, hero, 'heard'),
        ]).toEqual([1, 1]);
        // Not even with a tick that has not ended.
        hearNews(hero, 10);
        expect(getMoveFactor(content, hero, 'heard')).toBe(1);
        end();
        hearNews(hero, 9);
        expect(getMoveFactor(content, hero, 'heard')).toBe(1);
        hearNews(hero, 10);
        expect([
            getMoveFactor(content, hero, 'heard'),
            getSkillSpeed(content, hero, 'heard'),
        ]).toEqual([0.5, 0.5]);
        expect(hero.news).toEqual([]);
    });

    it('goes through several changes one after another, as each is heard of', () => {
        const { hero, end } = createInformed();
        const paces = [];
        giveBuff(content, hero, 'hurried', 0);
        end();
        giveBuff(content, hero, 'hurried', 0, { stacks: 2 });
        end();
        takeBuff(hero, 'hurried');
        end();
        for (const heard of [9, 10, 11, 12]) {
            hearNews(hero, heard);
            paces.push(getMoveFactor(content, hero, 'heard'));
        }
        expect(paces).toEqual([1, 2, 8, 1]);
    });

    it('goes on with what ran out for them, although the server gave it anew', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'hurried', 0);
        end();
        hearNews(hero, 10);
        for (let tick = 0; tick < 4; tick++) updateBuffs(content, hero);
        // Two ticks before it is over.
        giveBuff(content, hero, 'hurried', 0);
        end();
        expect(getMoveFactor(content, hero, 'heard')).toBe(2);
        updateBuffs(content, hero);
        updateBuffs(content, hero);
        expect(getMoveFactor(content, hero, 'heard')).toBe(1);
        hearNews(hero, 11);
        expect(getMoveFactor(content, hero, 'heard')).toBe(4);
    });

    it('goes at once by what they do to themselves, which their client replays', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'hurried', 0);
        end();
        changeSelf(content, hero, (self) => self.give('hurried', 2));
        expect(getMoveFactor(content, hero, 'heard')).toBe(4);
        hearNews(hero, 10);
        expect(getMoveFactor(content, hero, 'heard')).toBe(8);
    });

    it('has their cooldowns come back faster only once they have heard of it', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'eager', 0);
        end();
        expect(getCooldownRate(content, hero, 'heard')).toBe(1);
        hearNews(hero, 10);
        expect(getCooldownRate(content, hero, 'heard')).toBeGreaterThan(1);
    });

    it('goes by everything after half a second, even if their client says nothing', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'slowed', 0);
        end();
        for (let tick = 1; tick < HALF_A_SECOND; tick++) end();
        expect(getMoveFactor(content, hero, 'heard')).toBe(1);
        end();
        expect(getMoveFactor(content, hero, 'heard')).toBe(0.5);
        expect(hero.news).toEqual([]);
    });

    it('remembers no more than half a second, whatever happens to them meanwhile', () => {
        const { hero, end } = createInformed();
        for (let tick = 0; tick < 200; tick++) {
            giveBuff(content, hero, 'slowed', tick);
            giveBuff(content, hero, 'hurried', tick);
            end();
        }
        expect(hero.news).toHaveLength(HALF_A_SECOND);
    });

    it('remembers nothing of what changed nothing', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'sap', 0, { stacks: 20 });
        end();
        // There is no room for more.
        giveBuff(content, hero, 'sap', 0, { stacks: 5 });
        end();
        expect(hero.news).toHaveLength(1);
    });

    it('is the only thing that waits', () => {
        const { hero } = createInformed();
        giveBuff(content, hero, 'slowed', 0);
        expect(Object.keys(hero.buffs)).toEqual(['slowed']);
        expect(Object.keys(asHeard(hero).buffs)).toEqual([]);
    });
});

describe('what clients replay', () => {
    it('goes by what each of them has, client and server', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'ripe', 0);
        end();
        changeSelf(content, hero, (self) => {
            if (self.stacksOf('ripe') > 0) self.take('ripe');
            else self.give('slowed');
        });
        expect(Object.keys(hero.buffs)).toEqual([]);
        expect(Object.keys(asHeard(hero).buffs)).toEqual(['slowed']);
        hearNews(hero, 10);
        expect(asHeard(hero)).toBe(hero);
    });

    it('loses no news if its code fails, and changes nothing of them', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'slowed', 0);
        end();
        const { news } = hero;
        for (const failsAt of [1, 2]) {
            let calls = 0;
            const change = () =>
                changeForBoth(hero, (one) => {
                    if (++calls === failsAt) throw new Error('On purpose');
                    takeBuff(one, 'slowed');
                    giveBuff(content, one, 'hurried', 0);
                });
            expect(change).toThrow('On purpose');
            expect(hero.news).toBe(news);
            expect(Object.keys(hero.buffs)).toEqual(['slowed']);
        }
    });

    const bodied = { ...body, team: 'players' as const, skills: [], body: { slots: ['feet'] } };
    /** The boots give one of these, of which only the strongest stays of the second. */
    const booted = (ownBuff: string) =>
        ({
            ...{ room: content.room, actors: { hero: bodied }, skills: {} },
            items: { boots: { name: 'Boots', wornOn: 'feet', shape: ['#'], ownBuffs: [ownBuff] } },
            buffs: {
                strong: { seconds: 5, maxStacks: 9, moveFactor: 2 },
                strongest: { seconds: 5, maxStacks: 9, moveFactor: 2, strongestStays: true },
            },
        }) as unknown as Content;
    const wear = (worn: object) =>
        ({ bag: [], worn }) as unknown as NonNullable<Actor['inventory']>;

    it.each(['strong', 'strongest'])(
        'takes the %s buff of an item with it for both, also if the server had ended it already',
        (buff) => {
            const { world, hero, end } = createInformed();
            const game = booted(buff);
            giveBuff(game, hero, buff, 0, { stacks: 2 });
            end();
            hearNews(hero, 10);
            takeBuff(hero, buff);
            end();
            expect(getMoveFactor(game, hero, 'heard')).toBe(4);
            const before = wear({ feet: { id: 5, kind: 'boots' } });
            hero.inventory = wear({});
            settleLostAffixes(game, hero, before);
            expect(getMoveFactor(game, hero, 'heard')).toBe(1);
            expect(world.actors[0]?.news).toHaveLength(1);
        },
    );
});

describe('in a game', () => {
    /** Has a hero and a rat walk for so many ticks, whose client has heard `heard`, after they were given a buff. */
    async function walk(buff: string, ticks: number, input: Partial<ActorInput>) {
        const errors: unknown[] = [];
        const simulation = createSimulation(content, createWorld(), {
            onError: (error) => errors.push(error),
            onDisagreement() {},
            settle: () => new Promise((resolve) => setImmediate(resolve)),
        });
        const { world } = simulation;
        const [hero, rat] = ['hero', 'rat'].map((kind, index) =>
            spawnActor(world, content, kind, { x: 0, y: index * 10 }),
        ) as [Actor, Actor];
        // Only a client says what it has heard.
        if (input.heard !== undefined) simulation.addClient(hero.id);
        const all = { move: { x: 1, y: 0 }, aim: { x: 99, y: 0 }, ...input };
        let executed = false;
        const step = async () => {
            await simulation.step(new Map([[hero.id, all]]));
            executed ||= hero.action?.executed ?? false;
        };
        for (let tick = 0; tick < 10; tick++) await step();
        const began = hero.action && { ...hero.action };
        const [from, ratFrom] = [hero.position.x, rat.position.x];
        for (const one of [hero, rat]) giveBuff(content, one, buff, 0);
        for (let tick = 0; tick < ticks; tick++) await step();
        expect(errors).toEqual([]);
        return {
            hero,
            rat,
            executed,
            began,
            went: hero.position.x - from,
            ratWent: rat.position.x - ratFrom,
        };
    }
    /** What a hero walks in a tick. */
    const STEP = 6 / 60;

    it('holds monsters and whoever has no client at once', async () => {
        const { hero, rat, went, ratWent } = await walk('bound', 20, {});
        expect(went).toBeCloseTo(0);
        expect(ratWent).toBeCloseTo(0);
        expect([hero.news, rat.news]).toEqual([undefined, undefined]);
    });

    it('waits for half a second at most for a client that never hears of it', async () => {
        const { rat, went, ratWent } = await walk('bound', 120, { heard: 0 });
        expect(went / STEP).toBeGreaterThan(28);
        expect(went / STEP).toBeLessThan(32);
        expect(ratWent).toBeCloseTo(0);
        expect(rat.news).toBeUndefined();
    });

    it.each(['stunned', 'frozen'])(
        'has whoever is %s stop at once and never finish a skill, whatever their client has heard',
        async (buff) => {
            for (const input of [{}, { heard: 0 }]) {
                const { hero, began, executed, went } = await walk(buff, 60, {
                    skill: 0,
                    ...input,
                });
                expect(began?.executed).toBe(false);
                expect(executed).toBe(false);
                expect(hero.action).toBeNull();
                expect(went).toBeCloseTo(0);
            }
        },
    );
});

describe('someone with a client in a game', () => {
    function createGame() {
        const simulation = createSimulation(content, createWorld(), strictHost);
        const { world } = simulation;
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        simulation.addClient(hero.id);
        return {
            ...{ world, hero },
            step: (input: Partial<ActorInput> = {}) =>
                simulation.step(
                    new Map([[hero.id, { move: { x: 1, y: 0 }, aim: { x: 99, y: 0 }, ...input }]]),
                ),
        };
    }
    /** What a hero walks in a tick. */
    const STEP = 6 / 60;

    it('is held after half a second, although their client says nothing of what it heard', async () => {
        // Neither ever, nor any more.
        for (const first of [{}, { heard: 0 }]) {
            const { hero, step } = createGame();
            await step(first);
            giveBuff(content, hero, 'bound', 0);
            const from = hero.position.x;
            for (let tick = 0; tick < 200; tick++) await step();
            expect((hero.position.x - from) / STEP).toBeGreaterThan(28);
            expect((hero.position.x - from) / STEP).toBeLessThan(32);
        }
    });

    it('goes by what was heard from the start, before they have said anything', async () => {
        const { hero, step } = createGame();
        giveBuff(content, hero, 'bound', 0);
        await step({ heard: 0 });
        expect(hero.position.x).toBeCloseTo(STEP);
        await step({ heard: 1 });
        expect(hero.position.x).toBeCloseTo(STEP);
    });

    /** Holds a skill, with so much sap of which their client has heard `heard`, and says what became of it. */
    async function pour(sap: number, heard: number) {
        const { hero, step } = createGame();
        giveBuff(content, hero, 'sap', 0, { stacks: heard });
        await step();
        if (sap > heard) giveBuff(content, hero, 'sap', 0, { stacks: sap - heard });
        if (sap < heard) takeBuff(hero, 'sap', heard - sap);
        let ticks = 0;
        for (let tick = 0; tick < 25; tick++) {
            await step({ skill: 1, heard: 1 });
            if (hero.action) ticks++;
        }
        const left = asHeard(hero).buffs['sap']?.stacks ?? 0;
        return { ticks, now: hero.buffs['sap']?.stacks ?? 0, left };
    }

    it('begins what costs something only once they have it and have heard of it', async () => {
        expect(await pour(9, 9)).toEqual({ ticks: 0, now: 9, left: 9 });
        expect(await pour(20, 5)).toEqual({ ticks: 0, now: 20, left: 5 });
        // It is gone, whatever their client thinks.
        expect(await pour(5, 20)).toEqual({ ticks: 0, now: 5, left: 20 });
    });

    it('pays once for what they do, and only for as long as it goes on', async () => {
        const both = await pour(16, 16);
        // Ten to begin, and three twice.
        expect(both).toMatchObject({ now: 0, left: 0 });
        expect(both.ticks).toBeGreaterThan(10);
        // It ends when their client thinks so, and what they have beyond that stays.
        expect(await pour(20, 16)).toEqual({ ...both, now: 4 });
        // Nobody goes on with what is gone, nor pays for what doesn't go on.
        const less = await pour(12, 16);
        expect(less.ticks).toBeLessThan(both.ticks);
        expect(less).toMatchObject({ now: 2, left: 6 });
    });

    it('uses what follows on a skill once they have heard that it is due', async () => {
        const { hero, step } = createGame();
        await step({ heard: 0 });
        giveBuff(content, hero, 'ripe', 0);
        const use = async (heard: number) => {
            await step({ skill: 2, heard });
            const skill = hero.action?.skill;
            while (hero.action) await step({ heard });
            return skill;
        };
        expect(await use(1)).toBe('poke');
        expect(await use(2)).toBe('jab');
    });
});

it('gives a rider damage at once by the haste of their mount', () => {
    const look = { name: 'capsule', color: 0, height: 1 };
    const size = { width: 2, height: 2 };
    const at = { x: 0, y: 0 };
    const back = { name: 'back', label: 'Back', takes: 'back', silhouette: 'seat', at, size };
    const bodyOf = (name: string) => ({
        ...{ name, ...body, height: 1, slots: [back], size },
        models: { rider: { female: look }, beast: { female: look } },
    });
    const riding = {
        ...{ room: content.room, actors: {}, skills: {} },
        classes: {
            rider: { name: 'Rider', team: 'players', skills: [], bodies: ['human'] },
            beast: { name: 'Beast', team: 'players', skills: [], bodies: ['deer'] },
        },
        bodies: { human: bodyOf('Human'), deer: bodyOf('Deer') },
        buffs: { riding: {}, hurried: { seconds: 5, moveFactor: 1.5 } },
        items: {
            saddle: {
                ...{ name: 'Saddle', icon: 'M0 0Z', shape: ['#'], wornOn: 'back', drop: 1 },
                ...{ seat: { fits: ['human'], gives: 'riding' }, inherent: ['fast'] },
            },
        },
        affixes: {
            fast: {
                ...{ name: 'Fast', kind: 'suffix', family: 'fast', rollsOn: { back: 'any' } },
                tiers: [{ level: 1, min: 1, max: 1 }],
                forRider: (value: number, { pace }: { pace: number }) => ({
                    moreDamage: value * pace,
                }),
            },
        },
    } as unknown as Content;
    const world = createWorld(1);
    const [beast, rider] = ['beast', 'rider'].map((kind) =>
        spawnActor(world, riding, kind, { x: 0, y: 0 }),
    ) as [Actor, Actor];
    const saddle = { id: 7, kind: 'saddle', affixes: [{ id: 'fast', value: 1 }] };
    beast.inventory = { bag: [], worn: { back: saddle } };
    rider.ridesOn = beast.id;
    beast.news = [];
    giveBuff(riding, beast, 'hurried', 0);
    followMount(riding, world.actors, rider);
    expect(getMoveFactor(riding, beast, 'heard')).toBe(1);
    expect(rider.fromMount).toEqual({ moreDamage: 1.5 });
});
