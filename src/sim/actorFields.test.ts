import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { createUsed } from '../../tests/support/usedActor.ts';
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

const setup = () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    // Which only those have who have news.
    simulation.addClient(hero.id);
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
