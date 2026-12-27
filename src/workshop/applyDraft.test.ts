import { describe, expect, it } from 'vitest';
import { workshopContent as base } from '../../tests/support/workshopContent.ts';
import type { Change, Subject } from '../net/workshopChanges.ts';
import { listAffixesFor, rollItem } from '../sim/affixes.ts';
import { createRng } from '../sim/rng.ts';
import { applyDraft, listLinesOf } from './applyDraft.ts';
import { getChangeKey } from './draft.ts';
import { getLineShape, readPlain, retellLine } from './lineWording.ts';

const item = (id: string): Subject => ({ type: 'item', id });
const affix = (id: string): Subject => ({ type: 'affix', id });
const line: Change = {
    ...{ type: 'text', about: affix('sturdy'), value: 10, level: 1 },
    from: 'Blocks 10 damage every 6 s, with [[armor]].',
    text: 'Every 6 s, [[armor]] stops {value} damage within 3 m.',
};

/** How one change does by itself. */
function apply(change: Change, content = base) {
    const drafted = applyDraft(content, [change]);
    return { ...drafted, state: drafted.states.get(getChangeKey(change)) };
}

describe('fields', () => {
    it.each([
        ['name', 'Coat', 'Cloak', { name: 'Cloak' }],
        ['stats.armor', 4, 7, { stats: { armor: 7 } }],
        ['stats.health', null, 7, { stats: { armor: 4, health: 7 } }],
        ['stats.armor', 4, null, { stats: {} }],
        ['dropLevels', null, { from: 6 }, { dropLevels: { from: 6 } }],
        ['image.alt', 'Coat, seen from the front.', 'A coat.', { image: { alt: 'A coat.' } }],
    ])('change %s from %j to %j', (field, from, to, expected) => {
        const change: Change = { type: 'field', about: item('coat'), field, from, to };
        const { content, state } = apply(change);
        expect(state).toBe('open');
        expect(content.items?.coat).toMatchObject(expected);
        // The game itself stays as it is.
        expect(base.items?.coat).toMatchObject({ name: 'Coat', stats: { armor: 4 } });
    });

    it('let a new tag open an affix to an item, whichever comes first', () => {
        const changes: Change[] = [
            {
                ...{ type: 'field', about: affix('sturdy'), field: 'rollsOn' },
                ...{ from: { chest: 'any', head: 'any' }, to: { chest: ['light'], head: 'any' } },
            },
            {
                ...{ type: 'field', about: item('coat'), field: 'tags' },
                ...{ from: null, to: ['light'] },
            },
            {
                ...{ type: 'add', about: { type: 'tag', id: 'light' }, does: '' },
                fields: { name: 'light', description: 'Weighs little.' },
            },
        ];
        const list = (id: string, some: readonly Change[]) => {
            const { content } = applyDraft(base, some);
            const def = content.items?.[id];
            return def && listAffixesFor(content, def).map(([one]) => one);
        };
        expect(list('coat', changes.slice(0, 1))).not.toContain('sturdy');
        expect(list('coat', changes)).toContain('sturdy');
        expect(list('vest', changes)).not.toContain('sturdy');
        expect(list('hat', changes)).toContain('sturdy');
        const { content, states } = applyDraft(base, changes);
        expect(content.itemTags?.light).toEqual({ name: 'light', description: 'Weighs little.' });
        expect([...states.values()]).toEqual(['open', 'open', 'open']);
    });

    it('are the same in another order, where that means nothing', () => {
        const change = { type: 'field', about: affix('sturdy'), field: 'rollsOn' } as const;
        const to = { head: 'any', chest: 'any' } as const;
        expect(apply({ ...change, from: {}, to }).state).toBe('done');
    });

    it('are left out once taken away', () => {
        const change = { type: 'field', field: 'flavor', from: 'Warm.', to: null } as const;
        const { content } = apply({ ...change, about: item('coat') });
        expect(content.items?.coat).not.toHaveProperty('flavor');
    });
});

describe('when the game has gone on', () => {
    const rename = { type: 'field', field: 'name', about: item('coat') } as const;

    it('still applies to what has changed underneath, and says so', () => {
        const { content, state } = apply({ ...rename, from: 'Jacket', to: 'Cloak' });
        expect([state, content.items?.coat?.name]).toEqual(['moved', 'Cloak']);
    });

    it('knows what the game has by now', () => {
        expect(apply({ ...rename, from: 'Jacket', to: 'Coat' }).state).toBe('done');
        expect(apply({ type: 'remove', about: item('axe') }).state).toBe('done');
        const added = { type: 'add', about: item('hat'), like: 'coat', does: '' } as const;
        const { content, state } = apply({ ...added, fields: { name: 'Other hat' } });
        expect([state, content.items?.hat?.name]).toEqual(['done', 'Hat']);
        const said = 'Blocks {value} damage every 6 s, with [[armor]].';
        expect(apply({ ...line, from: 'Stops 10 hits.', text: said }).state).toBe('done');
    });

    it('leaves out what is about something that is gone', () => {
        expect(apply({ ...rename, about: item('axe'), from: 'Axe', to: 'Ax' }).state).toBe('gone');
        const speed = { type: 'field', field: 'weapon.speed', from: 1, to: 2 } as const;
        const { content, state } = apply({ ...speed, about: item('coat') });
        expect(state).toBe('gone');
        expect(content.items?.coat).not.toHaveProperty('weapon');
        expect(apply({ ...line, from: 'Stops 10 hits.', text: 'Stops hits.' }).state).toBe('gone');
        const like = { type: 'add', about: item('cape'), like: 'axe', does: '' } as const;
        expect(apply({ ...like, fields: {} }).state).toBe('gone');
    });
});

describe('adding and removing', () => {
    it('adds an item like another, without what is only that one’s', () => {
        const { content } = applyDraft(base, [
            { type: 'note', about: item('crown'), note: 'First' },
            {
                ...{ type: 'add', about: item('crown'), like: 'relic', does: 'Shines' },
                fields: { name: 'Crown', 'stats.health': 3 },
            },
        ]);
        const crown = content.items?.crown;
        expect(crown).toMatchObject({ name: 'Crown', wornOn: 'head', stats: { health: 3 } });
        for (const own of ['react', 'flavor', 'image']) expect(crown).not.toHaveProperty(own);
    });

    it('adds an affix that rolls and says its line', () => {
        const tiers = [{ level: 1, min: 7, max: 7 }];
        const { content, describeLines } = apply({
            ...{ type: 'add', about: affix('lucky'), does: '', text: 'Finds {value} coins.' },
            fields: {
                name: 'Lucky',
                kind: 'prefix',
                family: 'luck',
                rollsOn: { head: 'any' },
                tiers,
            },
        });
        const rolled = rollItem(content, 'hat', 1, 'magic', createRng(1), { wanted: ['lucky'] });
        expect(rolled.affixes).toContainEqual({ id: 'lucky', value: 7 });
        expect(listLinesOf(content, 'lucky', 7, 1, describeLines)).toEqual([
            { text: 'Finds 7 coins.', conditional: false },
        ]);
    });

    it('removes something, whatever else is changed about it', () => {
        const { content } = applyDraft(base, [
            { type: 'remove', about: affix('nimble') },
            { type: 'field', about: affix('nimble'), field: 'name', from: 'Nimble', to: 'Fast' },
        ]);
        expect(Object.keys(content.affixes ?? {})).toEqual(['sturdy', 'ofRest']);
    });
});

describe('lines', () => {
    it('are told in other words for any value', () => {
        const { content, describeLines, state } = apply(line);
        expect(state).toBe('open');
        const [told] = listLinesOf(content, 'sturdy', 17, 1, describeLines);
        // The 3 is new, so it is nothing that the affix rolls.
        expect(told?.text).toBe('Every 6 s, [[armor]] stops 17 damage within 3 m.');
        const [other] = listLinesOf(content, 'nimble', 5, 1, describeLines);
        expect(other?.text).toBe('+5 haste');
    });

    it('go once they are empty', () => {
        const { content, describeLines } = apply({ ...line, text: '' });
        expect(listLinesOf(content, 'sturdy', 10, 1, describeLines)).toEqual([]);
    });

    it('are the same with other numbers, and no others', () => {
        expect(getLineShape('Gain +1.5% for 3 s')).toBe(getLineShape('Gain +20% for 1 s'));
        const heal = { from: 'Heals 5', text: 'Mends {value}', value: 5 };
        expect(retellLine(heal, 'Hurts 5', 5)).toBeUndefined();
        // Twice the same number, of which only the first is rolled.
        const edit = { from: '6 damage for 6 s', text: '{value} fire damage for 6 s', value: 6 };
        expect(retellLine(edit, '9 damage for 6 s', 9)).toBe('9 fire damage for 6 s');
        // The code may round it, or go up in steps.
        const steps = { from: '3 hits', text: '{3 of 10} blows', value: 10 };
        expect(retellLine(steps, '4 hits', 11)).toBe('4 blows');
    });

    it('read plainly without their marks', () => {
        expect(readPlain('*Revenge:* [[50%|Armor]] on [[low health]]')).toBe(
            'Revenge: 50% on low health',
        );
    });
});

describe('chosen drawings', () => {
    const run = '2026-01-01_10-00-00';
    it.each([
        ['2 of this machine', 2, `${run}-inkWash`, 'coat-2.webp', 'done'],
        ['2 of the PC', { pc: 2 }, `${run}-pc-inkWash`, 'coat-2.webp', 'done'],
        ['2 of this machine', 2, `${run}-pc-inkWash`, 'coat-2.webp', 'open'],
        ['2 of the PC', { pc: 2 }, `${run}-inkWash`, 'coat-2.webp', 'open'],
        ['3 of the PC', { pc: 3 }, `${run}-pc-inkWash`, 'coat-2.webp', 'open'],
    ])('with an item that shows seed %s (%j), %s %s is %s', (_, seed, from, file, expected) => {
        const coat = base.items?.coat;
        if (!coat) throw new Error('No coat');
        const image = { alt: 'A coat.', style: 'inkWash', seed };
        const content = { ...base, items: { ...base.items, coat: { ...coat, image } } };
        const change: Change = {
            ...{ type: 'drawing', about: item('coat'), run: from, file },
            ...{ verdict: 'choose', note: '' },
        };
        expect(apply(change, content).state).toBe(expected);
    });
});
