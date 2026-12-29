import { strictHost } from './host.ts';
import type { ActorDef, Content, SkillDef } from '../../src/sim/content.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { createSimulation } from '../../src/sim/simulation.ts';
import type { DamageMix } from '../../src/sim/stats.ts';
import type { Actor, ActorInput } from '../../src/sim/world.ts';
import { createWorld, spawnActor } from '../../src/sim/world.ts';
import { content as game } from '../../src/content/gameContent.ts';

// Every skill that there is, so that the next one is covered as soon as it exists.
export const skills = game.skills as Readonly<Record<string, SkillDef>>;
/** Only those of players have an icon. */
export const ofPlayers = Object.keys(skills).filter((name) => skills[name]?.icon !== undefined);
const FULL = 100_000;

/** What some skills need or use up. */
const SUPPLIES = { sap: 100, dressed: 6, unwound: 3, tower: 1, death: 1, moon: 1, provoked: 1 };

/** What makes a skill the next one, for those that only follow another. */
const listFollowUps = (skill: string) =>
    Object.values(skills).flatMap(({ followUp }) => (followUp?.skill === skill ? followUp : []));

/** Uses a skill several times next to an ally and among enemies, and returns what the ally went through. */
export async function useSkill(skill: string, types: DamageMix, aimsAtAlly: boolean) {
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
