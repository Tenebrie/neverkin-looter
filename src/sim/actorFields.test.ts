import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { ACTOR_FIELDS } from './actorFields.ts';
import type { Content } from './content.ts';
import { createSimulation } from './simulation.ts';
import type { Actor } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 40 };
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: { ...body, team: 'players', skills: [], respawnTime: 1 },
        ghost: { ...body, team: 'players', skills: [] },
    },
    skills: {
        jab: {
            windup: 0.1,
            recovery: 0.2,
            moveFactor: 1,
            area: { range: 1, arc: 1 },
            execute() {},
        },
    },
    buffs: { curse: { seconds: 9 } },
};

/** Something in every part, none of which is how anyone starts. A new part doesn't compile here. */
const createUsed = (): Omit<Required<Actor>, 'id' | 'kind' | 'health'> => ({
    position: { x: 3, y: 4 },
    turn: 1,
    name: 'Wren',
    body: 'tall',
    gender: 'nonbinary',
    velocity: { x: 1, y: 2 },
    facing: 1,
    respawnIn: 5,
    action: { skill: 'jab', elapsed: 1, executed: false, aim: { x: 1, y: 0 } },
    cooldowns: { jab: 5 },
    buffs: { curse: { stacks: 1, ticksLeft: 9, source: 1 } },
    stamina: 2,
    barrier: { left: 3, since: 1 },
    ablation: { cold: { lost: 5, since: 1 } },
    runOut: 12,
    drag: { velocity: { x: 1, y: 0 }, ticksLeft: 4 },
    ridesOn: 7,
    carriedBy: 6,
    fromMount: { armor: 2 },
    leftover: 0.5,
    luck: 77,
    swings: 3,
    asleep: true,
    summoned: true,
    unit: { id: 8, size: 2 },
    experience: 12,
    invulnerable: true,
    label: 'Someone',
    pace: { still: 1, moved: 2, sinceRest: 3 },
    inGroup: true,
    sinceDodge: 3,
    impact: { luck: 77, share: 1 },
    spin: 2,
    inventory: { bag: [], worn: {} },
    chosenSkills: { 0: 'jab' },
    account: 9,
    memory: { seen: true },
    composure: { shaken: { by: 1, gained: 0, ticksLeft: 5 } },
});

const setup = () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const starts = structuredClone(hero);
    Object.assign(hero, createUsed());
    return { world, simulation, hero, starts };
};

/** What the table says is true of the actor. */
function expectFates(
    actor: Actor,
    before: Actor,
    starts: Actor,
    moment: 'classChange' | 'leaving',
) {
    for (const [name, fates] of Object.entries(ACTOR_FIELDS)) {
        const field = name as keyof Actor;
        // What starts by chance is only not what it was.
        if (fates[moment] === 'kept') expect(actor[field], name).toEqual(before[field]);
        if (fates[moment] === 'fresh') expect(actor[field], name).toEqual(starts[field]);
    }
}

it('takes nothing of the last class into the next that was not meant to last', () => {
    const { simulation, hero, starts } = setup();
    const before = structuredClone(hero);
    simulation.changeKind(hero.id, 'ghost');
    expect(hero.kind).toBe('ghost');
    expectFates(hero, before, starts, 'classChange');
});

it('brings back whoever left with all that lasts, and nothing else', () => {
    const { world, simulation, hero } = setup();
    const before = structuredClone(hero);
    const absence = simulation.removeActor(hero.id);
    if (!absence) throw new Error('Nobody left');
    const back = spawnActor(world, content, 'hero', { x: 0, y: 0 }, { id: absence.id });
    const starts = structuredClone(back);
    simulation.resume(back, absence);
    expect(back.id).toBe(before.id);
    expect(back.health).toBe(before.health);
    expectFates(back, before, starts, 'leaving');
});
