import { expect, it } from 'vitest';
import { findAffixDef, isUnique, rollItem } from '../sim/affixes.ts';
import { getActorDef } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { fitsSlot } from '../sim/items.ts';
import { createRng } from '../sim/rng.ts';
import { canRide } from '../sim/riding.ts';
import { getListedSkill } from '../sim/skills.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

it('has six affixes, whatever it rolls, and they all say the same', () => {
    for (const rarity of ['common', 'magic', 'rare', 'legendary'] as const)
        for (let seed = 0; seed < 20; seed++) {
            const { affixes = [] } = rollItem(content, 'honseMask', 5, rarity, createRng(seed));
            const lines = affixes.map(({ id, value }) =>
                findAffixDef(content, id)?.describe?.(value),
            );
            expect(lines).toEqual(Array(6).fill('Honse'));
        }
    expect(isUnique(content.items.honseMask)).toBe(true);
});

it('makes a honse of anyone, who can only walk', () => {
    const world = createWorld();
    for (const kind of Object.keys(content.classes)) {
        const actor = spawnActor(world, content, kind, { x: 0, y: 0 });
        actor.inventory = { bag: [], worn: { head: { id: 1, kind: 'honseMask' } } };
        const { model, body } = getActorDef(content, actor);
        expect(model?.name).toBe('honse');
        expect(body?.slots.map(({ label }) => label).toSorted()).toEqual([
            ...['Beast Back', 'Head', 'Hooves', 'Hooves'],
        ]);
        for (const slot of [0, 1, 2, 3, 4, 'secondary', 'dodge', 'recall'] as const)
            expect(getListedSkill(content, actor, slot)).toBeUndefined();
    }
});

it('can be ridden with a saddle, but does not ride', () => {
    const world = createWorld();
    const [honse, friend] = ['hexdealer', 'dancer'].map((kind) =>
        spawnActor(world, content, kind, { x: 0, y: 0 }),
    );
    if (!honse || !friend) throw new Error('They should both be there');
    const mask = { id: 1, kind: 'honseMask' };
    honse.inventory = { bag: [], worn: { head: mask, back: { id: 2, kind: 'highHorse' } } };
    expect(canRide(content, world.actors, friend, honse)).toBe(true);
    friend.inventory = { bag: [], worn: { head: { id: 3, kind: 'honseMask' } } };
    expect(canRide(content, world.actors, friend, honse)).toBe(false);
});

it('always has a place in a form for what turns players into it', () => {
    for (const item of Object.values<ItemDef>(content.items)) {
        const form = Object.entries(content.forms).find(([name]) => name === item.turnsInto)?.[1];
        expect(form === undefined).toBe(item.turnsInto === undefined);
        if (form) expect(form.slots.some((slot) => fitsSlot(item, slot))).toBe(true);
    }
});
