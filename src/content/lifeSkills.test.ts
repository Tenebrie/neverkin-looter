import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content, SkillDef } from '../sim/content.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { SimEvent } from '../sim/events.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { DamageMix } from '../sim/stats.ts';
import type { Actor, ActorInput } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content as game } from './gameContent.ts';

// Every skill that there is, so that the next one is covered as soon as it exists.
const skills = game.skills as Readonly<Record<string, SkillDef>>;
/** Only those of players have an icon. */
const ofPlayers = Object.keys(skills).filter((name) => skills[name]?.icon !== undefined);
const FULL = 100_000;

/** What some skills need or use up. */
const SUPPLIES = { sap: 100, dressed: 6, unwound: 3, tower: 1, death: 1, moon: 1, provoked: 1 };

/** What makes a skill the next one, for those that only follow another. */
const listFollowUps = (skill: string) =>
    Object.values(skills).flatMap(({ followUp }) => (followUp?.skill === skill ? followUp : []));

/** Uses a skill several times next to an ally and among enemies, and returns what the ally went through. */
async function use(skill: string, types: DamageMix, aimsAtAlly: boolean) {
    const base = { radius: 0.5, moveSpeed: 7, acceleration: 60, maxHealth: FULL };
    const user: ActorDef = {
        ...{ ...base, team: 'players', types, stats: { attackDamage: 10, spellPower: 10 } },
        // The first leaves ribbons, for those that pull them in or cut with them.
        skills: ['ribbonLashHeavy', skill],
    };
    const content: Content = {
        ...game,
        actors: {
            ...game.actors,
            user,
            ally: { ...base, team: 'players', skills: [] },
            post: { ...base, team: 'monsters', skills: [] },
        },
        // Every skill is known and can be used by anyone, with bare hands.
        classes: {},
        skills: Object.fromEntries(
            Object.entries(skills).map(([name, def]) => {
                const { ...bare } = def;
                delete bare.needs;
                return [name, bare];
            }),
        ),
    };
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const self = spawnActor(world, content, 'user', { x: 0, y: 0 });
    const ally = spawnActor(world, content, 'ally', { x: 2.4, y: 0.5 });
    const posts = [
        [2.4, -0.5],
        [3.4, 0],
        [1.2, 0.6],
    ].map(([x = 0, y = 0]) => spawnActor(world, content, 'post', { x, y }));
    ally.health = FULL / 2;
    const events: SimEvent[] = [];
    const buffs = new Set<string>();
    let least = ally.health;
    let hasMoved = false;
    const aimed = { aim: { ...ally.position }, ally: ally.id };
    const input: ActorInput = {
        move: { x: 0, y: 0 },
        ...(aimsAtAlly ? aimed : { aim: { x: 3.4, y: 0 } }),
    };
    const slots = [0, 1, 1, 1] as const;
    for (let tick = 0; tick < slots.length * 60; tick++) {
        const slot = slots[Math.floor(tick / 60)];
        const isAsking = tick % 60 < 20 && slot !== undefined;
        // It stands where it stood, also after a skill that carries it.
        if (tick % 60 === 0) {
            for (const [name, stacks] of Object.entries(SUPPLIES))
                giveBuff(content, self, name, self.id, { stacks });
            for (const { buff, stacks } of listFollowUps(slot === 0 ? 'ribbonLashHeavy' : skill))
                giveBuff(content, self, buff, self.id, { stacks });
            self.position = { x: 0, y: 0 };
            self.cooldowns = {};
        }
        events.push(
            ...(await simulation.step(
                new Map([[self.id, { ...input, ...(isAsking && { skill: slot }) }]]),
            )),
        );
        for (const name of Object.keys(ally.buffs)) buffs.add(name);
        least = Math.min(least, ally.health);
        hasMoved ||= ally.drag !== undefined || ally.action !== null;
    }
    const isAbout = (one: Actor) => (event: SimEvent) =>
        event.type === 'hit' && event.target === one.id;
    const wasUsed = events.some((event) => event.type === 'skill' && event.skill === skill);
    const direct = events.filter(
        (event) => event.type === 'hit' && event.source === self.id && !event.cause,
    );
    return {
        ...{ buffs, least, hasMoved, wasUsed },
        wasHit: events.some(isAbout(ally)),
        hits: direct.length,
        heals: events.filter((event) => event.type === 'heal' && event.target === ally.id).length,
        enemiesHealed: events.some(
            (event) => event.type === 'heal' && posts.some(({ id }) => id === event.target),
        ),
    };
}

describe.each(Object.keys(skills))('%s', (skill) => {
    it.each([true, false])('does nothing harmful to an ally, aimed at them: %s', async (atAlly) => {
        const before = await use(skill, { cold: 1 }, atAlly);
        for (const types of [{ cold: 0.5, life: 0.5 }, { life: 1 }]) {
            const with_ = await use(skill, types, atAlly);
            expect(with_.wasHit).toBe(false);
            expect(with_.hasMoved).toBe(before.hasMoved);
            expect(with_.least).toBe(before.least);
            expect(with_.enemiesHealed).toBe(false);
            const added = [...with_.buffs].filter((name) => !before.buffs.has(name));
            expect(added.filter((name) => name !== 'regeneration')).toEqual([]);
        }
        expect([before.wasHit, before.heals]).toEqual([false, 0]);
    });
});

/** The lash that comes before every skill, alone. It is always the same. */
const lashes = new Map<boolean, ReturnType<typeof use>>();
const useLash = (types: Parameters<typeof use>[1], atAlly: boolean) => {
    const lash = lashes.get(atAlly) ?? use('recall', types, atAlly);
    lashes.set(atAlly, lash);
    return lash;
};

/** How often a skill itself hits and heals, without that lash. */
async function countOwn(skill: string) {
    const types = { cold: 0.5, life: 0.5 };
    const counts = { hits: 0, heals: 0 };
    for (const atAlly of [true, false]) {
        const all = await use(skill, types, atAlly);
        const lash = await useLash(types, atAlly);
        counts.hits += all.hits - lash.hits;
        counts.heals += all.heals - lash.heals;
        expect(all.wasUsed, `${skill} was used`).toBe(true);
    }
    return counts;
}

it.each(ofPlayers.filter((name) => skills[name]?.damageType === undefined))(
    '%s heals an ally if it can hit an enemy next to them',
    async (skill) => {
        const { hits, heals } = await countOwn(skill);
        expect(heals > 0).toBe(hits > 0);
    },
);
