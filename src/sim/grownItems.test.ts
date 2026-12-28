import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import { isGrown } from './grownItems.ts';
import type { Inventory, ItemAction } from './inventory.ts';
import { changeLocker } from './inventory.ts';
import type { Item } from './items.ts';
import { planItemAction } from './loot.ts';
import { recordCharacter } from './savedGame.ts';
import { createSimulation } from './simulation.ts';
import { getStats } from './stats.ts';
import type { Actor } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const shape = { radius: 0.5, moveSpeed: 6, acceleration: 60, maxHealth: 40 };
const size = { width: 2, height: 2 };
const createSlot = (name: string, takes = name) => ({
    ...{ name, label: name, takes, at: { x: 0, y: 0 }, size },
});
const createItem = (wornOn: string) => ({ name: wornOn, icon: '', wornOn, shape: ['#'] });
const shared = { team: 'players', skills: [] };
// A crab has a claw where others wear a glove. A goat has a slot of the same name for something else.
const content = {
    room: { width: 60, height: 60 },
    actors: {},
    classes: {
        cook: { ...shared, name: 'Cook', bodies: ['human', 'crab'], wears: ['glove'] },
        smith: { ...shared, name: 'Smith', bodies: ['human', 'crab'] },
        monk: { ...shared, name: 'Monk', bodies: ['human'] },
    },
    bodies: {
        human: {
            ...{ name: 'Human', ...shape, height: 1, size },
            slots: [createSlot('head'), createSlot('hand')],
        },
        crab: {
            ...{ name: 'Crab', ...shape, height: 1, size },
            slots: [
                createSlot('head'),
                { ...createSlot('hand', 'pincer'), grows: 'claw' },
                createSlot('other', 'hand'),
            ],
        },
    },
    forms: {
        goat: {
            ...{ name: 'Goat', ...shape, size, skills: [] },
            model: { name: 'capsule', color: 0, height: 1 },
            slots: [createSlot('head'), createSlot('hand', 'hoof')],
        },
    },
    skills: {},
    items: {
        claw: { ...createItem('pincer'), stats: { armor: 3 } },
        glove: createItem('hand'),
        mask: { ...createItem('head'), turnsInto: 'goat' },
        shoe: createItem('hoof'),
    },
    levels: { thresholds: [10, 20, 30], worth: { ordinary: 1, ranks: {} } },
} as unknown as Content;

const CLAW = { kind: 'claw', level: 1 };
const affixes = [{ id: 'sharp', value: 4 }];
const place = (id: number, kind: string, x: number) => ({
    ...{ item: { id, kind }, x, y: 0, turns: 0 as const },
});

function setup(kind = 'smith', body = 'crab') {
    const world = createWorld();
    const simulation = createSimulation(content, world, strictHost);
    const actor = spawnActor(world, content, kind, { x: 0, y: 0 }, { body });
    const act = (item: ItemAction) =>
        simulation.step(new Map([[actor.id, { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 }, item }]]));
    return { world, simulation, actor, act };
}

const getInventory = ({ inventory }: Actor): Inventory => {
    if (!inventory) throw new Error('They should carry things');
    return inventory;
};
const getClaw = (actor: Actor): Item => {
    const claw = getInventory(actor).worn['hand'];
    if (claw?.kind !== 'claw') throw new Error('It should be there');
    return claw;
};
/** As if something had been used on it. */
const sharpen = (actor: Actor) => {
    const { worn, ...rest } = getInventory(actor);
    actor.inventory = { ...rest, worn: { ...worn, hand: { ...getClaw(actor), affixes } } };
};
/** Every claw there is, wherever it is. */
const countClaws = (world: ReturnType<typeof createWorld>) =>
    JSON.stringify([world.actors, world.drops]).split('"kind":"claw"').length - 1;

it('is there from the start, and only on a body that grows it', () => {
    expect(getClaw(setup().actor)).toMatchObject(CLAW);
    expect(getStats(content, setup().actor).armor).toBe(3);
    expect(getInventory(setup('smith', 'human').actor).worn).toEqual({});
    expect(isGrown(content, 'claw')).toBe(true);
    expect(isGrown(content, 'glove')).toBe(false);
});

it('stays where it is, whatever one does with it', async () => {
    const { world, actor, act } = setup();
    const { id } = getClaw(actor);
    const actions: ItemAction[] = [
        { type: 'take', item: id },
        { type: 'unequip', slot: 'hand' },
        { type: 'move', item: id },
        { type: 'equip', item: id },
        { type: 'sell', item: id, shop: 'any' },
        { type: 'sellTo', item: id, buyer: id },
        { type: 'handIn', item: id },
        { type: 'drop', towards: { x: 1, y: 0 } },
        { type: 'stow' },
    ];
    for (const action of actions) {
        const before = actor.inventory;
        expect(planItemAction(content, world, actor, action), action.type).toBeUndefined();
        await act(action);
        expect(actor.inventory, action.type).toBe(before);
    }
    const belongings = { inventory: getInventory(actor), locker: [] };
    for (const type of ['move', 'take'] as const)
        expect(changeLocker(content, belongings, { type, item: id })).toBeUndefined();
    expect(world.drops).toEqual([]);
});

it('lets nothing in its place, not even another of its kind', async () => {
    const { actor, act } = setup();
    const claw = getClaw(actor);
    for (const kind of ['glove', 'claw']) {
        actor.inventory = { bag: [], worn: { hand: claw }, held: { id: 900, kind } };
        await act({ type: 'wear', slot: 'hand' });
        expect(getInventory(actor)).toMatchObject({ worn: { hand: claw }, held: { id: 900 } });
    }
    actor.inventory = { bag: [place(901, 'claw', 0)], worn: { hand: claw } };
    await act({ type: 'equip', item: 901 });
    expect(getClaw(actor)).toBe(claw);
    // What fits elsewhere goes there.
    actor.inventory = { bag: [place(902, 'glove', 0)], worn: { hand: claw } };
    await act({ type: 'equip', item: 902 });
    expect(getInventory(actor).worn).toMatchObject({ hand: claw, other: { id: 902 } });
});

it('waits while they are something else, and is the same afterwards', async () => {
    const { world, actor, act } = setup();
    sharpen(actor);
    const claw = getClaw(actor);
    const bag = [place(901, 'mask', 0), place(902, 'shoe', 1)];
    actor.inventory = { ...getInventory(actor), bag };
    await act({ type: 'equip', item: 901 });
    expect(getActorDef(content, actor).name).toBe('Goat');
    // The form has a slot of that name, which is free for its own things.
    await act({ type: 'equip', item: 902 });
    expect(getInventory(actor)).toEqual({
        ...{ bag: [], dormant: { hand: claw } },
        worn: { head: { id: 901, kind: 'mask' }, hand: { id: 902, kind: 'shoe' } },
    });
    expect(getStats(content, actor).armor).toBe(0);
    expect(world.drops).toEqual([]);
    // In hand and put down again, which goes through everything that handles what is held.
    await act({ type: 'take', item: 901 });
    expect(getClaw(actor)).toBe(claw);
    expect(getInventory(actor).dormant).toBeUndefined();
    expect(world.drops.map(({ item }) => item.id)).toEqual([902]);
    await act({ type: 'wear', slot: 'head' });
    expect(getInventory(actor).dormant).toEqual({ hand: claw });
    expect(countClaws(world)).toBe(1);
});

it('keeps up with its owner’s level, also while it waits', async () => {
    const { simulation, actor, act } = setup();
    sharpen(actor);
    const { id } = getClaw(actor);
    simulation.interventions.giveExperience(actor, 10);
    expect(getClaw(actor)).toEqual({ id, kind: 'claw', level: 2, affixes });
    actor.inventory = { ...getInventory(actor), bag: [place(901, 'mask', 0)] };
    await act({ type: 'equip', item: 901 });
    simulation.interventions.giveExperience(actor, 10);
    expect(getInventory(actor).dormant?.['hand']).toMatchObject({ id, level: 3 });
    simulation.interventions.giveExperience(actor, -20);
    await act({ type: 'unequip', slot: 'head' });
    expect(getClaw(actor)).toEqual({ id, kind: 'claw', level: 1, affixes });
});

it.each([false, true])('is saved and loaded once, in a form: %s', async (isGoat) => {
    const { actor, act } = setup();
    sharpen(actor);
    if (isGoat) {
        actor.inventory = { ...getInventory(actor), bag: [place(901, 'mask', 0)] };
        await act({ type: 'equip', item: 901 });
    }
    const saved = { ...recordCharacter(content, actor), id: 'a', experience: 25 };
    expect(saved.items.filter(({ kind }) => kind === 'claw')).toHaveLength(1);
    const { world, simulation, actor: back, act: actBack } = setup();
    expect(simulation.restore(back, saved)).toEqual([]);
    expect(countClaws(world)).toBe(1);
    if (isGoat) {
        expect(getInventory(back).dormant?.['hand']).toMatchObject({ level: 3, affixes });
        await actBack({ type: 'unequip', slot: 'head' });
    }
    expect(getClaw(back)).toMatchObject({ level: 3, affixes });
});

it('grows on whoever is loaded without it, whose glove goes in the bag', () => {
    const { world, simulation, actor } = setup();
    const items = [
        { kind: 'glove', worn: ['hand'] },
        // Where it can't have come from.
        { kind: 'claw', bag: { x: 5, y: 0, turns: 0 } },
    ];
    const saved = { class: 'smith', body: 'crab', experience: 0, items, lootQueue: [] };
    expect(simulation.restore(actor, saved)).toEqual([]);
    expect(getClaw(actor)).toMatchObject(CLAW);
    expect(getInventory(actor).bag.map(({ item }) => item.kind)).toEqual(['glove']);
    expect(countClaws(world)).toBe(1);
});

it('grows on whoever is in a world that was kept from before, or comes back to one', () => {
    const { world, simulation, actor } = setup();
    actor.inventory = { bag: [], worn: {} };
    createSimulation(content, world, strictHost);
    expect(getClaw(actor)).toMatchObject(CLAW);
    actor.inventory = { bag: [], worn: {} };
    const absence = simulation.removeActor(actor.id);
    if (!absence) throw new Error('They should have left');
    const back = spawnActor(world, content, 'smith', { x: 0, y: 0 }, { body: 'crab' });
    simulation.resume(back, absence);
    expect(getClaw(back)).toMatchObject(CLAW);
    expect(countClaws(world)).toBe(1);
});

it('stays through another class with the same body, and goes with the body', () => {
    const { world, simulation, actor } = setup();
    sharpen(actor);
    const claw = getClaw(actor);
    simulation.changeKind(actor.id, 'cook');
    expect(getClaw(actor)).toEqual(claw);
    // What a class starts with goes where there is room for it.
    expect(getInventory(actor).worn['other']?.kind).toBe('glove');
    simulation.changeKind(actor.id, 'monk');
    expect(getInventory(actor).worn['hand']).toBeUndefined();
    expect(getInventory(actor).bag.map(({ item }) => item.kind)).toEqual(['glove']);
    expect(getInventory(actor).dormant).toBeUndefined();
    expect(countClaws(world)).toBe(0);
});
