import { describe, expect, it } from 'vitest';
import { workshopContent } from '../../tests/support/workshopContent.ts';
import type { Content } from '../sim/content.ts';
import { createDraft, STORED_AS } from './draft.ts';
import { createDraftUpgrade } from './oldDrafts.ts';

const { blade } = workshopContent.items ?? {};
const { sturdy } = workshopContent.affixes ?? {};
if (!blade?.weapon || !sturdy) throw new Error('The content of these tests has changed');
const bow = { ...blade, weapon: { ...blade.weapon, kind: 'bow', fights: 'ranged' as const } };
const foil = { ...blade, weapon: { ...blade.weapon, kind: 'foil' }, tags: ['light'] };
const handy = { ...sturdy, rollsOn: { hand: ['light'], head: 'any' } as const };
const base: Content = {
    ...workshopContent,
    items: { ...workshopContent.items, bow, foil },
    affixes: { ...workshopContent.affixes, handy },
};

/** What a draft that was kept earlier holds now. */
function load(...entries: unknown[]) {
    const storage = {
        getItem: (key: string) => (key === STORED_AS ? JSON.stringify(entries) : null),
        setItem() {},
        removeItem() {},
    };
    return createDraft(storage, () => {}, createDraftUpgrade(base)).list();
}
const edit = (id: string, field: string, from: unknown, to: unknown, sentIn?: string) => ({
    change: { type: 'field', about: { type: 'affix', id }, field, from, to },
    ...(sentIn !== undefined && { sentIn }),
});
const slots = (to: string[], sentIn?: string) =>
    edit('sturdy', 'rollsOn', ['chest', 'head'], to, sentIn);
const weapons = (to: unknown, sentIn?: string) => edit('sturdy', 'onWeapons', null, to, sentIn);
const now = (to: unknown, sentIn?: string) =>
    edit('sturdy', 'rollsOn', { chest: 'any', head: 'any' }, to, sentIn);

describe('a draft from before affixes asked for tags in each slot', () => {
    it('keeps its slots, and what it said about weapons', () => {
        expect(load(slots(['chest', 'hand']))).toEqual([now({ chest: 'any', hand: 'any' })]);
        expect(load(slots(['chest', 'hand']), weapons({ with: 'light' }))).toEqual([
            now({ chest: 'any', hand: ['light'] }),
        ]);
        expect(load(weapons({ with: 'bow' }), slots(['hand']))).toEqual([now({ hand: ['bow'] })]);
    });

    it.each([
        ['ranged', ['sword', 'foil']],
        ['light', ['sword', 'bow']],
        ['heavy', 'any'],
    ])('turns all but %s into the kinds that remain', (without, rule) => {
        expect(load(slots(['hand']), weapons({ without }))).toEqual([now({ hand: rule })]);
    });

    it('takes from the game what it said nothing about', () => {
        const from = { hand: ['light'], head: 'any' };
        expect(load(edit('handy', 'rollsOn', ['hand', 'head'], ['hand']))).toEqual([
            edit('handy', 'rollsOn', from, { hand: ['light'] }),
        ]);
        expect(load(edit('handy', 'onWeapons', { with: 'light' }, null))).toEqual([
            edit('handy', 'rollsOn', from, { hand: 'any', head: 'any' }),
        ]);
        // Nothing here is a weapon, so that this never did anything.
        expect(load(weapons({ with: 'light' }))).toEqual([]);
    });

    it('was sent only if all of it was', () => {
        const rule = weapons({ with: 'light' }, 'one');
        const to = { hand: ['light'] };
        expect(load(slots(['hand'], 'one'), rule)).toEqual([now(to, 'one')]);
        expect(load(slots(['hand']), rule)).toEqual([now(to)]);
    });

    it('keeps the tags of weapons, and what it added', () => {
        const about = { type: 'item', id: 'blade' };
        const tags = { type: 'field', about, from: null, to: ['light'] };
        expect(load({ change: { ...tags, field: 'weapon.tags' } })).toEqual([
            { change: { ...tags, field: 'tags' } },
        ]);
        const sabre = {
            type: 'add',
            about: { type: 'item', id: 'sabre' },
            like: 'blade',
            does: '',
        };
        const lucky = { type: 'add', about: { type: 'affix', id: 'lucky' }, text: '', does: '' };
        expect(
            load(
                { change: { ...sabre, fields: { 'weapon.speed': 2, 'weapon.tags': ['light'] } } },
                {
                    change: {
                        ...lucky,
                        fields: { rollsOn: ['hand', 'head'], onWeapons: { with: 'bow' } },
                    },
                },
                {
                    change: {
                        ...lucky,
                        about: { type: 'affix', id: 'odd' },
                        fields: { rollsOn: [] },
                    },
                },
            ).map(({ change }) => change),
        ).toEqual([
            { ...sabre, fields: { 'weapon.speed': 2, tags: ['light'] } },
            { ...lucky, fields: { rollsOn: { hand: ['bow'], head: 'any' } } },
            { ...lucky, about: { type: 'affix', id: 'odd' }, fields: { rollsOn: {} } },
        ]);
    });

    it('leaves everything else alone', () => {
        const note = { change: { type: 'note', about: { type: 'item', id: 'coat' }, note: 'Red' } };
        const today = now({ hand: ['light', 'bow'] }, 'one');
        expect(load(note, null, today, { change: {} })).toEqual([note, today]);
    });
});
