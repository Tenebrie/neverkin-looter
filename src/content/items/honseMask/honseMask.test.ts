import { expect, it } from 'vitest';
import { findAffixDef, isUnique, rollItem } from '../../../sim/affixes.ts';
import { getActorDef } from '../../../sim/content.ts';
import { listOutcomes } from '../../../sim/crafting.ts';
import type { Item, ItemDef } from '../../../sim/items.ts';
import { fitsSlot } from '../../../sim/items.ts';
import { createRng } from '../../../sim/rng.ts';
import { canRide } from '../../../sim/riding.ts';
import { getListedSkill } from '../../../sim/skills.ts';
import { createWorld, spawnActor } from '../../../sim/world.ts';
import { content } from '../../gameContent.ts';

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

it('gets nothing but Honse from threads as long as it lacks any', () => {
    const threads = Object.keys(content.items).filter((kind) => kind.endsWith('Thread'));
    expect(threads.length).toBeGreaterThan(3);
    let item: Item = { id: 1, kind: 'honseMask', level: 5 };
    for (let count = 0; count < 6; count++) {
        const outcomes = threads.flatMap((kind) => listOutcomes(content, { kind }, item, null));
        const added = outcomes.filter(({ affixes }) => affixes.length > count);
        expect(added.length).toBeGreaterThan(0);
        for (const { affixes } of added)
            for (const { id } of affixes) expect(id).toMatch(/^honse\d$/);
        const next = added[0]?.affixes.map(({ id }) => ({ id, value: 1 })) ?? [];
        item = { ...item, affixes: next };
    }
});

it('gets its Honse back from a Snow Globe', () => {
    const { affixes = [], ...mask } = rollItem(content, 'honseMask', 5, 'legendary', createRng(1));
    const prefix = Object.entries(content.affixes).find(
        ([id, def]) => def.kind === 'prefix' && !id.startsWith('honse'),
    );
    const odd = { id: prefix?.[0] ?? '', value: 1 };
    const item = { ...mask, id: 1, affixes: affixes.map((one, at) => (at === 0 ? odd : one)) };
    const outcomes = listOutcomes(content, { kind: 'snowGlobe' }, item, odd.id);
    expect(outcomes.map((one) => one.affixes[0]?.id)).toEqual([affixes[0]?.id]);
});

it('makes a honse of anyone, who can only walk', () => {
    const world = createWorld();
    for (const kind of Object.keys(content.classes)) {
        const actor = spawnActor(world, content, kind, { x: 0, y: 0 });
        actor.inventory = { bag: [], worn: { head: { id: 1, kind: 'honseMask' } } };
        const { model, body } = getActorDef(content, actor);
        expect(model?.name).toBe('honse');
        expect(body?.slots.map(({ label }) => label).toSorted()).toEqual([
            ...['Barding', 'Head', 'Hooves', 'Hooves'],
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
