import { describe, expect, it } from 'vitest';
import { workshopContent as base } from '../../tests/support/workshopContent.ts';
import { getKeyword, getKeywords } from '../client/keywords.ts';
import type { Change } from '../net/workshopChanges.ts';
import { toChange } from '../net/workshopChanges.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { rollItem } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { createRng } from '../sim/rng.ts';
import { countAffixChances } from './affixChances.ts';
import { findFamily, isOwnFamily } from './affixFamilies.ts';
import { applyDraft, listLinesOf } from './applyDraft.ts';
import { getCoverage, groupByFamily, listAffixes } from './catalogue.ts';
import { createDraft } from './draft.ts';
import { listMentions } from './keywordCatalogue.ts';
import { listItemsWith } from './previewPane.ts';
import { getReach } from './reachableAffixes.ts';
import { parseAddress } from './workshopAddress.ts';
import {
    addKeyword,
    copyAffixes,
    createWorkshop,
    getName,
    removeTag,
    setField,
} from './workshopState.ts';

/** A new affix with these fields, as the draft has it. */
const add = (
    id: string,
    fields: Extract<Change, { type: 'add' }>['fields'] = {},
    text = '',
): Change => ({
    ...{ type: 'add', about: { type: 'affix', id }, does: '', text },
    fields: {
        ...{ name: '', kind: 'prefix', family: '', rollsOn: { chest: 'any' } },
        tiers: [{ level: 1, min: 1, max: 1 }],
        ...fields,
    },
});

function start(content: Content, ...changes: Change[]) {
    const storage = { getItem: () => null, setItem() {}, removeItem() {} };
    const draft = createDraft(storage);
    for (const change of changes) draft.set(change);
    let address = parseAddress('');
    const nav = { getAddress: () => address, go: (to: typeof address) => void (address = to) };
    const ask = () => Promise.reject(new Error('Nobody to ask'));
    const workshop = createWorkshop(content, draft, ask, nav);
    return {
        workshop,
        getAffix: (id: string) => workshop.drafted.content.affixes?.[id] as AffixDef,
        list: () => draft.list().map(({ change }) => change),
        getAddress: () => address,
    };
}

describe('a new affix without a name or a family', () => {
    it('shows as one without a name, and is never in a family with another', () => {
        const { workshop, getAffix } = start(base, add('one'), add('two'), add('three'));
        expect(getName(workshop, { type: 'affix', id: 'one' })).toBe('Unnamed prefix');
        const families = ['one', 'two', 'three'].map((id) => getAffix(id).family);
        expect(new Set(families).size).toBe(3);
        expect(families.every(isOwnFamily)).toBe(true);
        // So that an item can have all of them.
        const wanted = ['one', 'two', 'three'];
        const { content } = workshop.drafted;
        const { affixes } = rollItem(content, 'coat', 1, 'legendary', createRng(1), { wanted });
        expect(affixes?.map(({ id }) => id)).toEqual(expect.arrayContaining(wanted));
    });

    it('is of its own even if a family is called like it', () => {
        const { getAffix } = start(base, add('one'), add('two', { family: 'one' }));
        expect(getAffix('one').family).not.toBe(getAffix('two').family);
    });
});

describe('a family', () => {
    const { sturdy } = base.affixes ?? {};
    if (!sturdy) throw new Error('The content of these tests has changed');
    const content = {
        ...base,
        affixes: { ...base.affixes, late: { ...sturdy, name: 'Late', family: 'lastOrders' } },
    };

    it.each(['lastOrders', 'Last orders', 'last-orders', ' LAST ORDERS '])(
        'is found as %j, whoever typed it',
        (family) => {
            const { workshop, getAffix } = start(content, add('new1', { family }));
            expect(getAffix('new1').family).toBe('lastOrders');
            const groups = groupByFamily(listAffixes(workshop.drafted.content));
            expect(groups.find((group) => group.family === 'lastOrders')?.members).toHaveLength(2);
            // Prefixes come first, also new ones after the game's suffixes.
            const kinds = groups.map(({ kind }) => kind);
            expect(kinds).toEqual(kinds.toSorted());
            // Also for one that the game has.
            setField(workshop, { type: 'affix', id: 'nimble' }, 'family', family);
            expect(getAffix('nimble').family).toBe('lastOrders');
        },
    );

    it('that only the draft has is found the same way', () => {
        const typed = [add('one', { family: 'Altered' }), add('two', { family: 'altered ' })];
        const { getAffix } = start(content, ...typed);
        expect(getAffix('two').family).toBe(getAffix('one').family);
        expect(findFamily(content, 'altered')).toBeUndefined();
        expect(findFamily(content, '')).toBeUndefined();
    });

    it('typed in other letters is no change to who is in it', () => {
        const { workshop, list } = start(content);
        setField(workshop, { type: 'affix', id: 'late' }, 'family', 'Last Orders');
        expect(list()).toEqual([]);
    });
});

describe('the lines of a new affix', () => {
    const tiers = [
        { level: 1, min: 10, max: 20 },
        { level: 6, min: 20, max: 40 },
    ];

    it('say what it rolled on each of their own', () => {
        const text = 'Deal {value} damage\nHeal {5 of 20} for 3 s\n';
        const { content, describeLines } = applyDraft(base, [add('new1', { tiers }, text)]);
        const read = (value: number) =>
            listLinesOf(content, 'new1', value, 1, describeLines).map((line) => line.text);
        expect(read(20)).toEqual(['Deal 20 damage', 'Heal 5 for 3 s']);
        expect(read(40)).toEqual(['Deal 40 damage', 'Heal 10 for 3 s']);
    });

    it('grow with the level if it does', () => {
        const roll = (grows: boolean, level: number) => {
            const fixed = [{ level: 1, min: 20, max: 20 }];
            const fields = { tiers: fixed, ...(grows && { grows }) };
            const { content, describeLines } = applyDraft(base, [
                add('new1', fields, 'Deal {value}'),
            ]);
            const options = { wanted: ['new1'] };
            const { affixes } = rollItem(content, 'coat', level, 'magic', createRng(1), options);
            const [rolled] = affixes?.filter(({ id }) => id === 'new1') ?? [];
            return listLinesOf(content, 'new1', rolled?.value ?? 0, level, describeLines)[0]?.text;
        };
        expect([roll(false, 1), roll(false, 9), roll(true, 1)]).toEqual([
            ...['Deal 20', 'Deal 20', 'Deal 20'],
        ]);
        expect(Number(roll(true, 9)?.slice(5))).toBeGreaterThan(20);
    });

    it('split for a rewording too', () => {
        const { content, describeLines } = applyDraft(base, [
            {
                ...{ type: 'text', about: { type: 'affix', id: 'sturdy' }, value: 20, level: 1 },
                from: 'Blocks 20 damage every 6 s, with [[armor]].',
                text: 'Block {value} damage\n\nevery {6 of 20} s\n',
            },
        ]);
        expect(
            listLinesOf(content, 'sturdy', 10, 1, describeLines).map(({ text }) => text),
        ).toEqual(['Block 10 damage', 'every 3 s']);
    });
});

describe('a copy', () => {
    const { nimble } = base.affixes ?? {};
    if (!nimble) throw new Error('The content of these tests has changed');
    const swift: AffixDef = {
        ...{ ...nimble, name: 'Swift', guaranteed: true, grows: true },
        alters: { tags: ['light'] },
    };
    const content = { ...base, affixes: { ...base.affixes, swift } };

    it('has the lines, the numbers and the rules of the first, and says what it is like', () => {
        const { workshop, list } = start(content);
        const [id = ''] = copyAffixes(workshop, ['sturdy']);
        expect(list()).toEqual([
            {
                ...{ type: 'add', about: { type: 'affix', id }, like: 'sturdy', does: '' },
                fields: {
                    ...{ name: '', kind: 'prefix', family: 'guard' },
                    rollsOn: { chest: 'any', head: 'any' },
                    tiers: [{ level: 1, min: 10, max: 20 }],
                },
                text: 'Blocks {value} damage every 6 s, with [[armor]].',
            },
        ]);
        // It is sent as it is.
        expect(list().map(toChange)).toEqual(list());
        for (const value of [10, 17])
            expect(listLinesOf(workshop.drafted.content, id, value, 1)).toEqual(
                listLinesOf(content, 'sturdy', value, 1),
            );
    });

    it('of a family has all of it under another name, as one step', () => {
        const { workshop, list, getAffix } = start(content);
        const ids = copyAffixes(workshop, ['nimble', 'swift'], 'Pace');
        expect(new Set(ids).size).toBe(2);
        expect(ids.map((id) => getAffix(id).family)).toEqual(['Pace', 'Pace']);
        expect(getAffix(ids[1] ?? '')).toMatchObject({
            ...{ guaranteed: true, grows: true, alters: { tags: ['light'] } },
        });
        workshop.draft.undo();
        expect(list()).toEqual([]);
    });

    it('of a new one is like what that is like, and in a family of its own as that is', () => {
        const { workshop, list, getAffix } = start(content);
        const [first = ''] = copyAffixes(workshop, ['sturdy']);
        const [second = ''] = copyAffixes(workshop, [first]);
        expect(list()[1]).toMatchObject({ like: 'sturdy', text: expect.any(String) as string });
        workshop.draft.set(add('alone', {}, 'Is alone'));
        const [third = ''] = copyAffixes(workshop, ['alone']);
        expect(list().at(-1)).not.toHaveProperty('like');
        expect(isOwnFamily(getAffix(third).family)).toBe(true);
        expect(getAffix(third).family).not.toBe(getAffix('alone').family);
        expect(new Set([first, second, third]).size).toBe(3);
    });
});

describe('a new keyword', () => {
    it('is found by whatever marks it, and explains it', () => {
        const { workshop, getAddress } = start(base, add('new1', {}, 'More [[affix power]]s'));
        const find = () => getKeyword(getKeywords(workshop.drafted.content), 'affix power');
        expect(find()).toBeUndefined();
        addKeyword(workshop, 'affix power');
        // Written small, it is an ordinary word.
        expect(find()).toMatchObject({ name: 'Affix Power', isPlainWord: true });
        expect(getAddress()).toMatchObject({ view: 'keywords', id: 'affixPower' });
        expect(listMentions(workshop.drafted).get('affix power')).toEqual([
            { about: { type: 'affix', id: 'new1' }, name: 'Unnamed prefix' },
        ]);
        setField(workshop, { type: 'keyword', id: 'affixPower' }, 'description', 'With [[armor]].');
        expect(find()?.description).toBe('With [[armor]].');
        expect(listMentions(workshop.drafted).get('armor')).toContainEqual({
            ...{ about: { type: 'keyword', id: 'affixPower' }, name: 'Affix Power' },
        });
        workshop.draft.set({ type: 'remove', about: { type: 'keyword', id: 'armor' } });
        expect(getKeyword(getKeywords(workshop.drafted.content), 'armor')).toBeUndefined();
    });
});

describe('an affix that alters its item', () => {
    const itemTags = { kind: { name: 'kind', description: 'Is kind.' } };
    const content: Content = { ...base, itemTags };
    const giver = add('giver', { alters: { tags: ['kind'] }, family: 'Altered' });
    const asker = add('asker', { rollsOn: { chest: ['kind'], head: ['kind'] } });

    it('opens the item to others in the chances, and says which it takes', () => {
        const { workshop } = start(content, giver, asker);
        const { drafted } = workshop;
        const { coat, hat } = drafted.content.items ?? {};
        if (!coat || !hat) throw new Error('The content of these tests has changed');
        const find = (def: typeof coat) =>
            getReach(drafted.content, def).affixes.find(({ id }) => id === 'asker');
        expect(find(coat)?.through).toEqual(['giver']);
        expect(find(hat)).toBeUndefined();
        expect(getCoverage(drafted.content, 'asker', 'chest')).toBe('altered');
        expect(getCoverage(drafted.content, 'asker', 'head')).toBe('none');
        expect(listItemsWith(drafted.content, 'asker').map(({ id }) => id)).toEqual([
            ...['coat', 'vest', 'robe'],
        ]);
        const chances = countAffixChances(drafted.content, 'coat', 1, 'rare');
        expect(chances.get('asker')).toBeGreaterThan(0);
        // Counted anew once it gives nothing.
        const about = { type: 'affix', id: 'giver' } as const;
        setField(workshop, about, 'alters', { weakType: 'fire' });
        expect(
            countAffixChances(workshop.drafted.content, 'coat', 1, 'rare').get('asker'),
        ).toBeUndefined();
    });

    it('gives nothing any more once its tag is removed', () => {
        const { workshop, getAffix } = start(content, giver, asker);
        removeTag(workshop, 'kind');
        expect(getAffix('giver').alters).toBeUndefined();
        expect(getAffix('asker').rollsOn).toEqual({});
    });
});

it('shows what could have a shelved affix, which nothing rolls', () => {
    const { workshop } = start(base);
    setField(workshop, { type: 'affix', id: 'nimble' }, 'shelved', true);
    const { content } = workshop.drafted;
    expect(countAffixChances(content, 'coat', 1, 'legendary').get('nimble')).toBeUndefined();
    expect(listItemsWith(content, 'nimble').map(({ id }) => id)).toEqual(['coat', 'vest', 'robe']);
});
