import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { ItemAction } from './inventory.ts';
import { recordCharacter } from './savedGame.ts';
import { createSimulation } from './simulation.ts';
import { getListedSkill } from './skills.ts';
import { placeSkill } from './skillChoice.ts';
import type { Actor, ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const shape = { radius: 0.5, moveSpeed: 6, acceleration: 60, maxHealth: 40 };
const createSlot = (name: string, takes = name) => ({
    ...{ name, label: name, takes, silhouette: takes, at: { x: 0, y: 0 } },
    size: { width: 2, height: 2 },
});
const size = { width: 2, height: 2 };
const skill = { windup: 0.3, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 } };
let hits = 0;
const createItem = (wornOn: string) => ({ name: wornOn, icon: '', wornOn, shape: ['#'] });
const content = {
    room: { width: 60, height: 60 },
    actors: {},
    classes: {
        tailor: {
            ...{ name: 'Tailor', team: 'players', bodies: ['human'] },
            ...{ skills: ['stitch', 'snip'], secondary: 'snip', dodge: 'hop' },
        },
    },
    bodies: {
        human: {
            ...{ name: 'Human', ...shape, height: 1, size },
            slots: [
                createSlot('head'),
                createSlot('torso'),
                createSlot('left', 'hand'),
                createSlot('right', 'hand'),
            ],
        },
    },
    forms: {
        goat: {
            ...{ name: 'Goat', ...shape, moveSpeed: 9, maxHealth: 70, size, skills: [] },
            model: { name: 'capsule', color: 0, height: 1 },
            slots: [createSlot('head'), createSlot('hoof')],
        },
    },
    skills: {
        stitch: {
            ...skill,
            execute() {
                hits++;
            },
        },
        snip: { ...skill, execute() {} },
        hop: { ...skill, execute() {} },
    },
    items: {
        mask: { ...createItem('head'), turnsInto: 'goat' },
        hat: createItem('head'),
        coat: createItem('torso'),
        oar: { ...createItem('hand'), fills: 2 },
        shoe: createItem('hoof'),
    },
} as unknown as Content;

const IDLE: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };

function setup() {
    const world = createWorld();
    const simulation = createSimulation(content, world, strictHost);
    const actor = spawnActor(world, content, 'tailor', { x: 0, y: 0 });
    const oar = { id: 903, kind: 'oar' };
    actor.inventory = {
        bag: [
            { item: { id: 901, kind: 'mask' }, x: 0, y: 0, turns: 0 },
            { item: { id: 904, kind: 'shoe' }, x: 1, y: 0, turns: 0 },
        ],
        worn: { torso: { id: 902, kind: 'coat' }, left: oar, right: oar },
    };
    const step = (input: Partial<ActorInput> = {}) =>
        simulation.step(new Map([[actor.id, { ...IDLE, ...input }]]));
    const act = (item: ItemAction) => step({ item });
    return { world, simulation, actor, step, act };
}

const listWorn = ({ inventory }: Actor) =>
    Object.entries(inventory?.worn ?? {}).map(([slot, { kind }]) => `${slot}: ${kind}`);

it('turns whoever wears it into something else, which drops what no longer fits', async () => {
    const { world, actor, act } = setup();
    const events = await act({ type: 'equip', item: 901 });
    expect(getActorDef(content, actor)).toMatchObject({
        ...{ name: 'Goat', team: 'players' },
        ...{ moveSpeed: 9, maxHealth: 70, skills: [] },
    });
    expect(listWorn(actor)).toEqual(['head: mask']);
    expect(world.drops.map(({ item, owner }) => [item.id, owner])).toEqual([
        [902, actor.id],
        [903, actor.id],
    ]);
    expect(events.map(({ type }) => type)).toContain('transform');
});

it('turns them back once it is off, and what only the form could wear falls down', async () => {
    const { world, actor, act } = setup();
    await act({ type: 'equip', item: 901 });
    await act({ type: 'equip', item: 904 });
    expect(listWorn(actor)).toEqual(['head: mask', 'hoof: shoe']);
    world.drops = [];
    await act({ type: 'unequip', slot: 'head' });
    expect(getActorDef(content, actor)).toMatchObject({ moveSpeed: 6, dodge: 'hop' });
    expect(listWorn(actor)).toEqual([]);
    expect(world.drops.map(({ item }) => item.id)).toEqual([904]);
});

it('has only the skills of the form, and what they chose waits for them', async () => {
    const { actor, step, act } = setup();
    actor.chosenSkills = placeSkill({}, 'stitch', 'secondary');
    await act({ type: 'equip', item: 901 });
    for (const slot of [0, 1, 'secondary', 'dodge'] as const) {
        expect(getListedSkill(content, actor, slot)).toBeUndefined();
        await step({ skill: slot });
        expect(actor.action).toBeNull();
    }
    await step({ skillChoice: {} });
    await act({ type: 'unequip', slot: 'head' });
    expect(getListedSkill(content, actor, 'secondary')).toBe('stitch');
});

it('ends what they were doing', async () => {
    const { actor, step, act } = setup();
    hits = 0;
    await step({ skill: 0 });
    expect(actor.action).not.toBeNull();
    await act({ type: 'equip', item: 901 });
    expect(actor.action).toBeNull();
    for (let tick = 0; tick < 60; tick++) await step();
    expect(hits).toBe(0);
});

it('goes in the bag when picked up, however free the head is', async () => {
    const { world, actor, act } = setup();
    actor.inventory = { bag: [], worn: {} };
    const spot = { x: 0, y: 0 };
    const mask = { id: 950, kind: 'mask' };
    world.drops = [{ id: 950, item: mask, position: spot, from: spot, droppedAt: 0 }];
    await act({ type: 'pickUp', drop: 950 });
    expect(listWorn(actor)).toEqual([]);
    expect(actor.inventory.bag.map(({ item }) => item.id)).toEqual([950]);
});

it('is saved and loaded with everything on it, and with their own body', async () => {
    const { actor, act } = setup();
    await act({ type: 'equip', item: 901 });
    await act({ type: 'equip', item: 904 });
    const saved = recordCharacter(content, actor);
    expect(saved).toMatchObject({ class: 'tailor', body: 'human' });
    const { world, simulation } = setup();
    const back = spawnActor(world, content, 'tailor', { x: 0, y: 0 });
    simulation.restore(back, saved);
    expect(listWorn(back)).toEqual(['head: mask', 'hoof: shoe']);
    expect(back.health).toBe(70);
});
