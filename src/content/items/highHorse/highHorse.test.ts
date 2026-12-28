import { expect, it } from 'vitest';
import { rollItem } from '../../../sim/affixes.ts';
import { listOutcomes } from '../../../sim/crafting.ts';
import { createRng } from '../../../sim/rng.ts';
import { content } from '../../gameContent.ts';

const OWN = ['heavySaddle', 'ofTheCharge', 'ofTheHighSeat'];

it('always comes with what makes it a saddle, and more the rarer it is', () => {
    for (const rarity of ['common', 'magic', 'rare', 'legendary'] as const)
        for (let seed = 0; seed < 30; seed++) {
            const { affixes = [] } = rollItem(content, 'highHorse', 5, rarity, createRng(seed));
            const ids = affixes.map(({ id }) => id);
            expect(ids).toEqual(expect.arrayContaining(OWN));
            expect(new Set(ids).size).toBe(ids.length);
        }
});

it('is the only item that those are on', () => {
    for (const kind of Object.keys(content.items ?? {}).filter((one) => one !== 'highHorse'))
        for (let seed = 0; seed < 5; seed++) {
            const item = rollItem(content, kind, 5, 'legendary', createRng(seed));
            for (const { id } of item.affixes ?? []) expect(OWN).not.toContain(id);
        }
});

it('keeps them whatever is crafted on it', () => {
    const tools = Object.entries(content.items ?? {}).filter(([, { memento }]) => memento);
    expect(tools.length).toBeGreaterThan(3);
    const item = { id: 1, ...rollItem(content, 'highHorse', 5, 'legendary', createRng(3)) };
    for (const [kind] of tools)
        for (const id of [null, ...(item.affixes ?? []).map((one) => one.id)]) {
            const outcomes = listOutcomes(content, { kind }, item, id);
            if (id !== null && OWN.includes(id)) expect(outcomes).toEqual([]);
            for (const { affixes } of outcomes)
                expect(affixes.map((one) => one.id)).toEqual(expect.arrayContaining(OWN));
        }
});
