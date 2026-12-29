import { describe, expect, it } from 'vitest';
import { getCooldownRate, getMoveFactor, getSkillSpeed } from './actorStats.ts';
import { createSelfContext, giveBuff, takeBuff, updateBuffs } from './buffs.ts';
import type { Content } from './content.ts';
import { asHeard, dateNews, hearNews } from './heardBuffs.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput, World } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, moveSpeed: 6, acceleration: 1000, maxHealth: 100 };
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', skills: ['jab'] },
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
    },
    buffs: {
        slowed: { seconds: 5, moveFactor: 0.5, skillSpeed: 0.5 },
        hurried: { seconds: 0.1, maxStacks: 5, moveFactor: 2 },
        eager: { seconds: 5, stats: { tempo: 100 } },
        bound: { seconds: 5, moveFactor: 0, holds: true },
        stunned: { seconds: 5, stuns: true },
        // Also slows, as one could be made that does both.
        frozen: { seconds: 5, stuns: true, moveFactor: 0.5, skillSpeed: 0.5 },
    },
};

/** Someone whose client has said what it heard, and so whose news are kept. */
function createInformed(): { world: World; hero: Actor; end: () => void } {
    const world = createWorld();
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.news = [];
    world.tick = 10;
    return { world, hero, end: () => dateNews(world.actors, world.tick++) };
}

describe('the pace of someone whom a client predicts', () => {
    it('goes by a buff once they have heard of it, and no sooner', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'slowed', 0);
        expect(hero.buffs['slowed']).toBeDefined();
        expect([getMoveFactor(content, hero), getSkillSpeed(content, hero)]).toEqual([1, 1]);
        // Not even with a tick that has not ended.
        hearNews(hero, 10);
        expect(getMoveFactor(content, hero)).toBe(1);
        end();
        hearNews(hero, 9);
        expect(getMoveFactor(content, hero)).toBe(1);
        hearNews(hero, 10);
        expect([getMoveFactor(content, hero), getSkillSpeed(content, hero)]).toEqual([0.5, 0.5]);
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
            paces.push(getMoveFactor(content, hero));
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
        expect(getMoveFactor(content, hero)).toBe(2);
        updateBuffs(content, hero);
        updateBuffs(content, hero);
        expect(getMoveFactor(content, hero)).toBe(1);
        hearNews(hero, 11);
        expect(getMoveFactor(content, hero)).toBe(4);
    });

    it('goes at once by what they do to themselves, which their client replays', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'hurried', 0);
        end();
        createSelfContext(content, hero).give('hurried', 2);
        expect(getMoveFactor(content, hero)).toBe(4);
        hearNews(hero, 10);
        expect(getMoveFactor(content, hero)).toBe(8);
    });

    it('has their cooldowns come back faster only once they have heard of it', () => {
        const { hero, end } = createInformed();
        giveBuff(content, hero, 'eager', 0);
        end();
        expect(getCooldownRate(content, hero)).toBe(1);
        hearNews(hero, 10);
        expect(getCooldownRate(content, hero)).toBeGreaterThan(1);
    });

    it('is the only thing that waits', () => {
        const { hero } = createInformed();
        giveBuff(content, hero, 'slowed', 0);
        expect(Object.keys(hero.buffs)).toEqual(['slowed']);
        expect(Object.keys(asHeard(hero).buffs)).toEqual([]);
    });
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
