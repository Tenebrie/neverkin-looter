import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, ClassDef, Content, SkillDef } from '../sim/content.ts';
import { giveBuff } from '../sim/buffs.ts';
import { createSimulation } from '../sim/simulation.ts';
import { listChoosableSkills } from '../sim/skillChoice.ts';
import type { Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content as game } from './gameContent.ts';

// Every skill there is, used right next to a wall with someone behind it. None may need to think of walls.

/** How long to wait for what a skill does, at least. Some go on for longer. */
const SECONDS = 3;
const ORIGIN = 1000;
const at = (x: number, y: number): Vec2 => ({ x: ORIGIN + x, y: ORIGIN + y });
const CELL = 0.5;
/** Two rooms with a thin wall between them, from x = 9 to 9.5, and the same without it. */
const build = (middle: string) => {
    const row = `#${'.'.repeat(17)}${middle}${'.'.repeat(18)}#`;
    const edge = '#'.repeat(row.length);
    return [edge, ...Array.from({ length: 22 }, () => row), edge];
};
const CLOSED = build('#');
const OPEN = build('.');

const victim: ActorDef = {
    ...{ radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 1e6, skills: [] },
    team: 'monsters',
};
const victims = { behindWall: victim, playerBehindWall: { ...victim, team: 'players' as const } };
const all: Content = game;
/** What skills cost, or need to do anything. */
const READY = { sap: 100, tower: 2, death: 2, moon: 2 };

/** Those who can use a skill, or for what only buffs and ties use, one class and one monster. */
function listUsers(skill: string): string[] {
    const isAmong = (listed: readonly (string | undefined)[]) =>
        listed.some((name) => {
            const { variations = [], followUp } = all.skills[name ?? ''] ?? {};
            return (
                [name, ...variations, followUp?.skill].includes(skill) ||
                variations.some((one) => all.skills[one]?.followUp?.skill === skill)
            );
        });
    const users = [...Object.keys(all.classes ?? {}), ...Object.keys(all.actors)].filter((kind) =>
        isAmong(listChoosableSkills(all, { kind })),
    );
    return users.length > 0 ? users : ['dancer', 'brute'];
}

/** The game, but this skill is the only one of its user, who needs nothing for it. */
function createContent(skill: string, user: string): Content {
    const def = { ...all.skills[skill] } as SkillDef;
    for (const need of ['canUse', 'needs', 'variations', 'followUp'] as const) delete def[need];
    const change = <Def extends ActorDef | ClassDef>(defs: Readonly<Record<string, Def>> = {}) =>
        Object.fromEntries(
            Object.entries(defs).map(([kind, one]) => [
                kind,
                // Others of its kind do nothing, such as those that it summons.
                kind === user
                    ? { ...one, skills: [skill], opensAt: {}, think: () => undefined }
                    : one,
            ]),
        ) as Record<string, Def>;
    return {
        ...all,
        actors: { ...change(all.actors), ...victims },
        classes: change(all.classes),
        skills: { ...all.skills, [skill]: def },
    };
}

/** Whether a skill does anything to someone on the other side, from anywhere and aimed anywhere there. */
async function reaches(skill: string, kind: string, rows: readonly string[]): Promise<boolean> {
    const content = createContent(skill, kind);
    const { windup = 0, recovery = 0 } = all.skills[skill] ?? {};
    // Up to the end of the bar, for those that keep to a beat.
    const seconds = recovery > SECONDS ? windup + recovery + 2 : SECONDS;
    const isPlayer = kind in (all.classes ?? {}) || all.actors[kind]?.team === 'players';
    // Some skills choose by chance where they go, which comes from who uses them. So every try has someone else.
    let tries = 0;
    for (const x of [8.49, 6.5]) {
        for (const aim of [at(10.01, 6), at(13, 6), at(8.9, 6)]) {
            const world = createWorld(1);
            world.nextId += tries++ * 10;
            const dungeon = { origin: at(0, 0), cell: CELL, rows, entrance: at(2, 2) };
            world.rift = { openedAt: 0, dungeon, props: [] };
            const simulation = createSimulation(content, world, strictHost);
            const user = spawnActor(world, content, kind, at(x, 6));
            // Those who turn slowly only attack whoever is ahead of them.
            user.facing = 0;
            const spots = [at(10.01, 6), at(10.01, 7.6), at(10.01, 4.4), at(13, 6)];
            const others = spots.map((spot) =>
                spawnActor(world, content, isPlayer ? 'behindWall' : 'playerBehindWall', spot),
            );
            const [first] = others;
            if (!first) throw new Error('Nobody there');
            for (const [buff, stacks] of Object.entries(READY))
                giveBuff(content, user, buff, user.id, { stacks });
            giveBuff(content, user, 'provoked', first.id);
            // The waltz cuts by itself, so it is only there for its own test. Ribbons right through the wall, to someone and to spots.
            world.ties = (skill === 'waltzCut' ? ['waltz'] : ['laid', 'held']).map(
                (tie, index) => ({
                    ...{ id: 900 + index, kind: tie, owner: user.id, since: 0, until: 9999 },
                    from: { actor: user.id },
                    to: tie === 'held' ? { actor: first.id } : { spot: at(13, 6) },
                }),
            );
            const input = { move: { x: 0, y: 0 }, aim };
            for (let tick = 0; tick < seconds * 60; tick++) {
                const now = tick === 0 ? { ...input, skill: 0 as const } : input;
                const events = await simulation.step(new Map([[user.id, now]]));
                const isHit = events.some(
                    (event) =>
                        event.type === 'hit' &&
                        event.source === user.id &&
                        others.some(({ id }) => id === event.target),
                );
                const isTouched = others.some(({ buffs }) =>
                    Object.values(buffs).some(({ source }) => source === user.id),
                );
                if (isHit || isTouched) return true;
            }
        }
    }
    return false;
}

const cases = Object.keys(all.skills).flatMap((skill) =>
    listUsers(skill).map((user) => [skill, user] as const),
);

/** What only moves, helps or prepares its user or their friends. Anything else has to hit someone without the wall. */
const HARMLESS: readonly string[] = [
    ...[
        'charge',
        'costumeChange',
        'dodgeRoll',
        'glideBack',
        'glissade',
        'houseOfCards',
        'leap',
        'recall',
        'relief',
    ],
    ...[
        'refreshments',
        'sapflow',
        'shieldFriends',
        'silence',
        'splitApart',
        'stackTheDeck',
        'theFool',
        'theWorld',
        'wardFriends',
    ],
];

describe('behind a wall in a closed room', () => {
    it.each(cases)('nobody feels %s of %s, which reaches them without it', async (skill, user) => {
        expect(await reaches(skill, user, CLOSED)).toBe(false);
        expect(await reaches(skill, user, OPEN)).toBe(!HARMLESS.includes(skill));
    });
});

it('is no way to let go of a ribbon: whoever it holds is still pulled', async () => {
    const world = createWorld(1);
    const dungeon = { origin: at(0, 0), cell: CELL, rows: CLOSED, entrance: at(2, 2) };
    world.rift = { openedAt: 0, dungeon, props: [] };
    const content = createContent('pirouette', 'dancer');
    const simulation = createSimulation(content, world, strictHost);
    const dancer = spawnActor(world, content, 'dancer', at(7, 6));
    const held = spawnActor(world, content, 'behindWall', at(12, 6));
    const ends = { from: { actor: dancer.id }, to: { actor: held.id } };
    world.ties = [{ id: 900, kind: 'held', owner: dancer.id, ...ends, since: 0, until: 9999 }];
    const input = { move: { x: 0, y: 0 }, aim: at(8, 6) };
    for (let tick = 0; tick < 40; tick++)
        await simulation.step(
            new Map([[dancer.id, tick === 0 ? { ...input, skill: 0 as const } : input]]),
        );
    // As far as the wall lets them.
    expect(held.position.x).toBeCloseTo(ORIGIN + 10);
});
