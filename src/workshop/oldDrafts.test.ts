import { describe, expect, it } from 'vitest';
import { workshopContent } from '../../tests/support/workshopContent.ts';
import type { Content } from '../sim/content.ts';
import { applyDraft } from './applyDraft.ts';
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

describe('a draft from before rewordings said which numbers go with what was rolled', () => {
    const about = { type: 'affix', id: 'sturdy' };
    const from = 'Blocks 15 damage every 6 s, with [[armor]].';
    const old = { type: 'text', about, from, value: 15, level: 7 };
    const read = (to: string, more: object = {}) =>
        load({ change: { ...old, to, ...more }, sentIn: 'one' });

    it.each([
        ['Stop 15 damage each 6 s, up to 3 times', 'Stop {value} damage each 6 s, up to 3 times'],
        ['6 s, 15 damage\n15 more', '6 s, {value} damage\n{value} more'],
        ['', ''],
    ])('keeps what %j read as, and that it was sent', (to, text) => {
        expect(read(to)).toEqual([{ change: { ...old, text }, sentIn: 'one' }]);
    });

    it('goes by what the line says if the game has another by now', () => {
        expect(read('Stop 15 in 2 s', { from: 'Breaks 15 in 2 s' })).toMatchObject([
            { change: { text: 'Stop {value} in 2 s' } },
        ]);
    });

    it('is as it was once it has been kept anew', () => {
        const [entry] = read('Stop 15 damage for 15 s');
        expect(load(entry)).toEqual([entry]);
        const fixed = { ...old, text: 'Stop 15 damage' };
        expect(load({ change: fixed })).toEqual([{ change: fixed }]);
    });

    it('keeps new affixes as they were written, in the family that theirs reads like', () => {
        const fields = {
            ...{ name: 'Anatine', kind: 'prefix', family: 'Guard', rollsOn: { chest: 'any' } },
            tiers: [{ level: 1, min: 4, max: 6 }],
        };
        const text = '+5% [[armor]]\n+{value}% haste\n';
        const change = {
            ...{ type: 'add', about: { type: 'affix', id: 'anatine' }, text, does: '' },
            fields,
        };
        const kept = load({ change, sentIn: 'one' });
        expect(kept).toEqual([{ change, sentIn: 'one' }]);
        const { content } = applyDraft(
            base,
            kept.map((entry) => entry.change),
        );
        expect(content.affixes?.anatine?.family).toBe('guard');
    });
});

describe('a draft from when an outfit had one implicit, which needed three pieces', () => {
    const NONE = { on: null, text: '' };
    const old = (from: unknown, to: unknown) => ({
        change: { type: 'implicit', about: { type: 'outfit', id: 'tailors' }, from, to },
        sentIn: 'folder',
    });
    const upgrade = (from: unknown, to: unknown) =>
        load(old(from, to)).map(({ change, sentIn }) => {
            if (change.type !== 'implicit') throw new Error('No implicit');
            const { on, from: was, to: now } = change;
            return { on, was, now, sentIn };
        });
    const words = (text: string) => ({ pieces: 3, text });

    it('keeps it on its piece', () => {
        expect(upgrade(NONE, { on: 'hat', text: 'Sew' })).toEqual([
            { on: 'hat', was: null, now: words('Sew'), sentIn: 'folder' },
        ]);
        expect(upgrade({ on: 'hat', text: 'Sew' }, { on: 'hat', text: 'Sew more' })).toEqual([
            { on: 'hat', was: words('Sew'), now: words('Sew more'), sentIn: 'folder' },
        ]);
    });

    it('takes it from one piece and puts it on the other', () => {
        expect(upgrade({ on: 'hat', text: 'Sew' }, { on: 'coat', text: 'Sew' })).toEqual([
            { on: 'hat', was: words('Sew'), now: null, sentIn: 'folder' },
            { on: 'coat', was: null, now: words('Sew'), sentIn: 'folder' },
        ]);
    });

    it('keeps one that waits for its piece', () => {
        expect(upgrade(NONE, { on: null, text: 'Sew' })).toEqual([
            { on: null, was: null, now: words('Sew'), sentIn: 'folder' },
        ]);
    });
});
