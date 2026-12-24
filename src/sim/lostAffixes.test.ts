import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { defineAffix } from './affixes.ts';
import { giveBuff } from './buffs.ts';
import type { Content } from './content.ts';
import type { Item, SlotDef } from './items.ts';
import { createSimulation } from './simulation.ts';
import type { WeaponDef } from './weapons.ts';
import type { ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const slot = (name: string, takes: string): SlotDef => ({
    ...{ name, label: name, takes, at: { x: 0, y: 0 }, size: { width: 2, height: 2 } },
});
const affix = { kind: 'prefix', rollsOn: {}, tiers: [{ level: 1, min: 1, max: 1 }] } as const;
const remembers = {
    state: { count: 0 },
    transient: true,
    react: { update: ({ state }: { state: { count: number } }) => void state.count++ },
};
const weapon: WeaponDef = {
    ...{ kind: 'blade', fights: 'melee', power: 'attack' },
    damage: { min: 1, max: 1 },
};

const content: Content = {
    room: { width: 20, height: 20 },
    skills: {},
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
            skills: [],
            body: {
                slots: [slot('main', 'hand'), slot('off', 'hand'), slot('body', 'chest')],
                size: { width: 6, height: 6 },
            },
        },
    },
    buffs: { braced: { maxStacks: 100, strongestStays: true }, quick: { maxStacks: 100 } },
    items: {
        foil: { name: 'Foil', icon: '', shape: ['#'], wornOn: 'hand', weapon },
        coat: { name: 'Coat', icon: '', shape: ['#'], wornOn: 'chest' },
    },
    affixes: {
        alone: defineAffix<{ count: number }>({
            ...{ ...affix, ...remembers, name: 'Alone', family: 'alone' },
            needs: ({ isSingleWielding }) => isSingleWielding,
            ownBuffs: ['quick'],
        }),
        always: defineAffix<{ count: number }>({
            ...{ ...affix, ...remembers, name: 'Always', family: 'always' },
        }),
        bracing: defineAffix({
            ...{ ...affix, name: 'Bracing', family: 'bracing' },
            ownBuffs: ['braced'],
        }),
    },
};
const make = (id: number, kind: string, rolled: Record<string, number>): Item => ({
    ...{ id, kind },
    affixes: Object.entries(rolled).map(([one, value]) => ({ id: one, value })),
});

function start(worn: Record<string, Item>, bag: Item[] = []) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.inventory = {
        bag: bag.map((item, index) => ({ item, x: index, y: 0, turns: 0 as const })),
        worn,
    };
    const act = (item?: ActorInput['item']) =>
        simulation.step(
            new Map([
                [hero.id, { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 }, ...(item && { item }) }],
            ]),
        );
    return { hero, act };
}

it('forget and lose their buffs once what they need is gone, and start over when it is back', async () => {
    const foil = make(1, 'foil', { alone: 1, always: 1 });
    const { hero, act } = start({ main: foil }, [make(2, 'foil', {})]);
    await act();
    await act();
    giveBuff(content, hero, 'quick', hero.id, { stacks: 5 });
    expect(foil.state?.affixes).toEqual({ alone: { count: 2 }, always: { count: 2 } });
    await act({ type: 'equip', item: 2 });
    expect(Object.keys(hero.inventory?.worn ?? {})).toEqual(['main', 'off']);
    expect(hero.buffs.quick).toBeUndefined();
    // The other needs nothing, and goes on.
    expect(foil.state?.affixes).toEqual({ always: { count: 3 } });
    await act({ type: 'unequip', slot: 'off' });
    await act();
    expect(foil.state?.affixes.alone).toEqual({ count: 1 });
});

it('leave no more of a strength than the strongest that is still worn gives', async () => {
    const worn = () => ({
        main: make(1, 'foil', { bracing: 40 }),
        off: make(2, 'foil', { bracing: 10 }),
        body: make(3, 'coat', { bracing: 25 }),
    });
    const { hero, act } = start(worn());
    giveBuff(content, hero, 'braced', hero.id, { stacks: 40 });
    const left: (number | undefined)[] = [];
    for (const slot of ['off', 'main', 'body']) {
        await act({ type: 'unequip', slot });
        left.push(hero.buffs.braced?.stacks);
    }
    expect(left).toEqual([40, 25, undefined]);
});
