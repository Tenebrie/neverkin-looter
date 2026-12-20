import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { findEntityInReach, removeEntities, spawnEntity } from './entities.ts';
import { createGroundSource } from './ground.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, populateRoom, spawnActor } from './world.ts';

const body = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] };
const used: string[] = [];
const content: Content = {
    room: {
        width: 40,
        height: 40,
        props: [{ kind: 'tree', position: { x: 10, y: 0 } }],
        entities: [{ kind: 'lever', position: { x: -4, y: 0 } }],
        actors: [{ kind: 'keeper', position: { x: 4, y: 0 } }],
    },
    actors: {
        hero: { ...body, team: 'players', reach: 2, interact: () => used.push('hero') },
        keeper: { ...body, team: 'monsters', reach: 2, interact: () => used.push('keeper') },
    },
    entities: {
        lever: { reach: 2, interact: () => used.push('lever') },
        rock: { solid: 1 },
    },
    props: { tree: { solid: 1 } },
    skills: {},
};

function setup() {
    used.length = 0;
    const world = createWorld(1);
    populateRoom(world, content);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    return { world, hero };
}

it('gives everything that can come and go an id of its own', () => {
    const { world, hero } = setup();
    const ids = [...world.plainEntities, ...world.actors].map(({ id }) => id);
    expect(world.plainEntities.map(({ kind }) => kind)).toEqual(['lever']);
    expect(world.actors.map(({ kind }) => kind)).toEqual(['keeper', 'hero']);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toContain(hero.id);
});

it('lets players use any entity in reach, whether it is an actor or not, but never themselves', async () => {
    const { world, hero } = setup();
    const simulation = createSimulation(content, world, strictHost);
    const still = { x: 0, y: 0 };
    for (const x of [0, -3, 3]) {
        hero.position = { x, y: 0 };
        await simulation.step(new Map([[hero.id, { move: still, aim: still, interact: true }]]));
    }
    expect(used).toEqual(['lever', 'keeper']);
});

it('does not let players use the dead', () => {
    const { world, hero } = setup();
    hero.position = { x: 3, y: 0 };
    const find = () => findEntityInReach(content, world, hero, () => true)?.entity.kind;
    expect(find()).toBe('keeper');
    for (const actor of world.actors) if (actor.kind === 'keeper') actor.health = 0;
    expect(find()).toBeUndefined();
});

it('blocks the way with solid props, and with solid entities for as long as they are there', () => {
    const { world } = setup();
    const groundFor = createGroundSource(content);
    const pushedFrom = (x: number) => {
        const position = { x, y: 0 };
        groundFor(world).confine({ position, velocity: { x: 0, y: 0 } }, 0.5);
        return position.x;
    };
    expect(pushedFrom(9)).toBe(8.5);
    expect(pushedFrom(-9)).toBe(-9);
    const before = groundFor(world);
    expect(groundFor(world)).toBe(before);

    const rock = spawnEntity(world, { kind: 'rock', position: { x: -10, y: 0 } });
    expect(pushedFrom(-9)).toBe(-8.5);
    removeEntities(world, ({ id }) => id === rock.id);
    expect(pushedFrom(-9)).toBe(-9);
});
