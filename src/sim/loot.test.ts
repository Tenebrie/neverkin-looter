import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import type { ItemAction } from './inventory.ts';
import { BAG } from './inventory.ts';
import type { BodyDef } from './items.ts';
import { createGround } from './ground.ts';
import { spawnEntity } from './entities.ts';
import {
    createLoot,
    findDropInReach,
    PICK_UP_REACH,
    planItemAction,
    UNKNOWN_KIND,
} from './loot.ts';
import { createSimulation } from './simulation.ts';
import type { Actor } from './world.ts';
import { createWorld, populateRoom, spawnActor } from './world.ts';

const slot = (name: string, takes: string) => ({
    name,
    label: name,
    takes,
    at: { x: 0, y: 0 },
    size: { width: 2, height: 2 },
});
const shape = (slots: BodyDef['slots']): BodyDef => ({
    slots,
    size: { width: 10, height: 9 },
});
const stats = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] };
const look = { icon: '' };
const content: Content = {
    room: {
        width: 60,
        height: 60,
        entities: [{ kind: 'chest', position: { x: 0, y: -2 } }],
    },
    actors: {
        hero: {
            ...stats,
            team: 'players',
            body: shape([slot('head', 'head'), slot('back', 'back')]),
            wears: ['cap'],
        },
        ghost: {
            ...stats,
            team: 'players',
            body: shape([slot('head', 'head'), slot('feet', 'feet')]),
            wears: ['cap', 'shoe'],
        },
        wolf: { ...stats, team: 'monsters' },
    },
    entities: {
        chest: { reach: 2, interact: (ctx) => ctx.dropItems(['cap', 'pack']) },
        cabinet: { reach: 2, interact: (ctx) => ctx.dropItems(['charm', 'charm']) },
    },
    items: {
        cap: { ...look, name: 'Cap', wornOn: 'head', shape: ['##'] },
        pack: { ...look, name: 'Pack', wornOn: 'back', shape: ['###', '#.#'] },
        shoe: { ...look, name: 'Shoe', wornOn: 'feet', shape: ['#'] },
        // A unique.
        charm: { ...look, name: 'Charm', wornOn: 'head', shape: ['#'], drop: 1, react: {} },
        // Fills the whole bag.
        crate: {
            ...look,
            name: 'Crate',
            wornOn: 'back',
            shape: Array<string>(BAG.height).fill('#'.repeat(BAG.width)),
        },
    },
    skills: {},
};

function setup() {
    const world = createWorld(1);
    populateRoom(world, content);
    const simulation = createSimulation(content, world, strictHost);
    const [hero, other] = [0, 1].map((x) => spawnActor(world, content, 'hero', { x, y: 0 })) as [
        Actor,
        Actor,
    ];
    const still = { x: 0, y: 0 };
    const act = (actor: Actor, wanted: { item?: ItemAction; interact?: boolean }) =>
        simulation.step(new Map([[actor.id, { move: still, aim: still, ...wanted }]]));
    const wait = async (seconds: number) => {
        for (let tick = 0; tick < seconds * TICK_RATE; tick++) await simulation.step(new Map());
    };
    return { world, simulation, hero, other, act, wait };
}

it('gives everyone with a body what they wear from the start, and nobody else anything', () => {
    const { world, hero } = setup();
    expect(hero.inventory?.worn.head?.kind).toBe('cap');
    const wolf = spawnActor(world, content, 'wolf', { x: 5, y: 5 });
    expect(wolf.inventory).toBeUndefined();
});

it('drops things for whoever opened the chest, and only they can pick them up for a while', async () => {
    const { world, hero, other, act, wait } = setup();
    await act(hero, { interact: true });
    expect(world.drops.map(({ item }) => item.kind)).toEqual(['cap', 'pack']);
    const [cap, pack] = world.drops;
    if (!cap || !pack) throw new Error('Nothing dropped');
    expect(cap.owner).toBe(hero.id);
    expect(
        Math.hypot(cap.position.x - pack.position.x, cap.position.y - pack.position.y),
    ).toBeGreaterThan(0.5);

    await act(other, { item: { type: 'pickUp', drop: cap.id } });
    expect(world.drops).toHaveLength(2);
    await act(hero, { item: { type: 'pickUp', drop: cap.id } });
    expect(world.drops).toEqual([pack]);
    expect(hero.inventory?.bag.map(({ item }) => item)).toEqual([cap.item]);

    await wait(20);
    expect(findDropInReach(world.drops, other, world.tick)).toBe(pack);
    await act(other, { item: { type: 'pickUp', drop: pack.id } });
    expect(world.drops).toEqual([]);
    // Nothing was on their back, so it goes there.
    expect(other.inventory?.worn.back).toBe(pack.item);
    expect(other.inventory?.bag).toEqual([]);
});

it('gives what a chest holds identified, and picking up a unique discovers its kind', async () => {
    const { world, hero, act } = setup();
    world.plainEntities = [];
    spawnEntity(world, { kind: 'cabinet', position: { x: 0, y: -2 } });
    await act(hero, { interact: true });
    const [first, second] = world.drops;
    expect(first?.unidentified).toBeUndefined();
    const events = await act(hero, { item: { type: 'pickUp', drop: first?.id ?? 0 } });
    expect(world.discovered).toEqual(['charm']);
    expect(events).toEqual([
        { type: 'discovery', actor: hero.id, kind: 'charm', position: hero.position },
    ]);
    // Once is enough.
    const again = await act(hero, { item: { type: 'pickUp', drop: second?.id ?? 0 } });
    expect(again).toEqual([]);
    expect(world.discovered).toEqual(['charm']);
    expect(hero.inventory?.bag).toHaveLength(2);
});

it('lets a client, which knows only the shape of an unidentified unique, check that it fits', () => {
    const world = createWorld(1);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const lying = { position: { x: 1, y: 0 }, from: { x: 0, y: 0 }, droppedAt: 0 };
    const crate = { id: 900, kind: 'crate' };
    world.drops = [
        { id: 5, item: { id: 5, kind: UNKNOWN_KIND }, ...lying, unidentified: { shape: ['#'] } },
    ];
    const pickUp = { type: 'pickUp', drop: 5 } as const;
    // Only the server can put it away.
    expect(planItemAction(content, world, hero, pickUp)).toEqual({
        inventory: hero.inventory,
        pickedUp: 5,
    });
    const full = { bag: [{ item: crate, x: 0, y: 0, turns: 0 as const }], worn: {} };
    hero.inventory = full;
    expect(planItemAction(content, world, hero, pickUp)).toEqual({ inventory: full, redropped: 5 });
    const toHand = { ...pickUp, toHand: true };
    expect(planItemAction(content, world, hero, toHand)?.pickedUp).toBe(5);
    hero.inventory = { ...full, held: { id: 901, kind: 'cap' } };
    expect(planItemAction(content, world, hero, toHand)?.redropped).toBe(5);
});

it('picks up only what is in reach', async () => {
    const { world, hero, act } = setup();
    await act(hero, { interact: true });
    hero.position = { x: 0, y: 2 + PICK_UP_REACH + 1.5 };
    expect(findDropInReach(world.drops, hero, world.tick)).toBeUndefined();
    const [first] = world.drops;
    await act(hero, { item: { type: 'pickUp', drop: first?.id ?? 0 } });
    expect(world.drops).toHaveLength(2);
});

it('tosses what is held towards a spot, free for anyone, and keeps one item in one place', async () => {
    const { world, hero, other, act } = setup();
    const cap = hero.inventory?.worn.head;
    await act(hero, { item: { type: 'take', item: cap?.id ?? 0 } });
    expect(hero.inventory?.held).toBe(cap);
    expect(hero.inventory?.worn).toEqual({});
    await act(hero, { item: { type: 'drop', towards: { x: 20, y: 0 } } });
    expect(hero.inventory?.held).toBeUndefined();
    const [drop] = world.drops;
    expect(drop?.item).toBe(cap);
    expect(drop?.owner).toBeUndefined();
    // About as far as ever, however far away the spot is, and never out of reach.
    const { x = 0, y = 0 } = drop?.position ?? {};
    expect(Math.hypot(x, y)).toBeGreaterThan(1.5);
    expect(Math.hypot(x, y)).toBeLessThan(PICK_UP_REACH);
    expect(Math.abs(Math.atan2(y, x))).toBeLessThan(0.5);
    await act(other, { item: { type: 'pickUp', drop: drop?.id ?? 0 } });
    expect(other.inventory?.bag.map(({ item }) => item)).toEqual([cap]);
    // Gone from the ground, it can't be picked up twice.
    await act(hero, { item: { type: 'pickUp', drop: drop?.id ?? 0 } });
    expect(hero.inventory?.bag).toEqual([]);
});

it('lets the dead do nothing with their items', async () => {
    const { hero, act } = setup();
    hero.health = 0;
    await act(hero, { item: { type: 'take', item: hero.inventory?.worn.head?.id ?? 0 } });
    expect(hero.inventory?.held).toBeUndefined();
});

it('puts away what was held when someone leaves, and gives it all back when they return', async () => {
    const { world, simulation, hero, act } = setup();
    await act(hero, { item: { type: 'take', item: hero.inventory?.worn.head?.id ?? 0 } });
    const absence = simulation.removeActor(hero.id);
    expect(absence?.kept.inventory?.held).toBeUndefined();
    expect(absence?.kept.inventory?.bag.map(({ item }) => item.kind)).toEqual(['cap']);
    const returned = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    if (absence) simulation.resume(returned, absence);
    expect(returned.inventory).toEqual(absence?.kept.inventory);
});

it('packs or drops what a new body can’t wear, and gives what it starts with once', async () => {
    const { world, simulation, hero, act } = setup();
    await act(hero, { interact: true });
    const pack = world.drops.find(({ item }) => item.kind === 'pack');
    await act(hero, { item: { type: 'pickUp', drop: pack?.id ?? 0 } });
    await act(hero, { item: { type: 'equip', item: pack?.id ?? 0 } });
    expect(hero.inventory?.worn.back).toBe(pack?.item);
    const cap = hero.inventory?.worn.head;
    simulation.changeKind(hero.id, 'ghost');
    // It has a cap already, so it only gets the shoe.
    const shoe = hero.inventory?.worn.feet;
    expect(hero.inventory?.worn).toEqual({ head: cap, feet: shoe });
    expect(shoe?.kind).toBe('shoe');
    expect(hero.inventory?.bag.map(({ item }) => item)).toEqual([pack?.item]);
    // Without feet, the shoe goes in the bag, and it stays the only one after changing back.
    simulation.changeKind(hero.id, 'hero');
    simulation.changeKind(hero.id, 'ghost');
    expect(hero.inventory?.worn).toEqual({ head: cap });
    expect(hero.inventory?.bag.map(({ item }) => item)).toEqual([pack?.item, shoe]);
});

it('picks up into the hand when asked, and without room drops it again where it lay', async () => {
    const { world, hero, act } = setup();
    await act(hero, { interact: true });
    const [first, second] = world.drops;
    await act(hero, { item: { type: 'pickUp', drop: first?.id ?? 0, toHand: true } });
    expect(hero.inventory?.held).toBe(first?.item);
    expect(hero.inventory?.bag).toEqual([]);
    await act(hero, { item: { type: 'drop', towards: { x: 20, y: 0 } } });

    const crate = { id: 900, kind: 'crate' };
    if (hero.inventory)
        hero.inventory = {
            worn: { ...hero.inventory.worn, back: { id: 901, kind: 'pack' } },
            bag: [{ item: crate, x: 0, y: 0, turns: 0 }],
        };
    const before = hero.inventory;
    await act(hero, { item: { type: 'pickUp', drop: second?.id ?? 0 } });
    expect(hero.inventory).toBe(before);
    expect(world.drops.find(({ id }) => id === second?.id)).toEqual({
        ...second,
        from: second?.position,
        droppedAt: world.tick,
    });
    // Also if it was to go in a hand that is full.
    await act(hero, { item: { type: 'pickUp', drop: second?.id ?? 0, toHand: true } });
    await act(hero, { item: { type: 'pickUp', drop: first?.id ?? 0, toHand: true } });
    expect(hero.inventory?.held).toBe(second?.item);
    expect(world.drops.map(({ item, droppedAt }) => [item, droppedAt])).toEqual([
        [first?.item, world.tick],
    ]);
});

it('leaves what is held in the hand of someone who leaves with a full bag', async () => {
    const { world, simulation, hero, act } = setup();
    await act(hero, { item: { type: 'take', item: hero.inventory?.worn.head?.id ?? 0 } });
    const cap = hero.inventory?.held;
    const crate = { id: 900, kind: 'crate' };
    if (hero.inventory)
        hero.inventory = { ...hero.inventory, bag: [{ item: crate, x: 0, y: 0, turns: 0 }] };
    const absence = simulation.removeActor(hero.id);
    expect(absence?.kept.inventory?.held).toEqual(cap);
    expect(world.drops).toEqual([]);
});

it('lands on the open side of a wall, when it drops right next to one', () => {
    // A wall one cell thick, from x = 1006 to 1008, between two rooms.
    const dungeon = {
        origin: { x: 1000, y: 1000 },
        cell: 2,
        rows: ['#########', '#..#....#', '#..#....#', '#########'],
        entrance: { x: 1003, y: 1003 },
    };
    const ground = createGround(content, { rift: { dungeon, props: [] }, plainEntities: [] });
    const world = createWorld(1);
    const loot = createLoot(
        content,
        world,
        () => ground,
        () => {},
    );
    // As when a monster dies against the wall, and some of its loot spirals out into it.
    loot.drop(['cap', 'pack', 'shoe', 'cap', 'pack', 'shoe'], { x: 1005.4, y: 1003 });
    expect(world.drops).toHaveLength(6);
    for (const { position } of world.drops) {
        expect(position.x).toBeLessThanOrEqual(1006 - 0.3 + 1e-9);
        expect(position.x).toBeGreaterThan(1002);
        expect(position.y).toBeGreaterThan(1002);
        expect(position.y).toBeLessThan(1006);
    }
});
