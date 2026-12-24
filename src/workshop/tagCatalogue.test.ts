import { describe, expect, it } from 'vitest';
import { workshopContent } from '../../tests/support/workshopContent.ts';
import type { Change } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import { createDraft } from './draft.ts';
import { groupTagsAt, listWeaponTags, toggleTag, withoutTag, withRule } from './tagCatalogue.ts';
import { parseAddress } from './workshopAddress.ts';
import { createWorkshop, removeTag } from './workshopState.ts';

const { coat, vest } = workshopContent.items ?? {};
const { sturdy, nimble } = workshopContent.affixes ?? {};
if (!coat || !vest || !sturdy || !nimble) throw new Error('The content of these tests has changed');
const base: Content = {
    ...workshopContent,
    itemTags: {
        light: { name: 'light', description: 'Weighs little.' },
        odd: { name: 'odd', description: 'Is odd.' },
    },
    items: {
        ...workshopContent.items,
        coat: { ...coat, tags: ['light'] },
        vest: { ...vest, tags: ['light', 'odd'] },
    },
    affixes: {
        ...workshopContent.affixes,
        sturdy: { ...sturdy, rollsOn: { chest: ['light', 'odd'], head: 'any' } },
        nimble: { ...nimble, rollsOn: { chest: ['light'], hand: ['sword'] } },
    },
};

describe('the tags that an affix can ask for', () => {
    it('are those that something there has, then those that it could be given', () => {
        expect(listWeaponTags(base)).toEqual([
            ...['sword', 'melee', 'ranged', 'attack', 'spell', 'oneHanded', 'twoHanded'],
        ]);
        expect(groupTagsAt(base, 'hand', 'any')).toEqual([
            { title: 'Kind', tags: ['sword'] },
            { title: 'Fights', tags: ['melee', 'attack', 'oneHanded'] },
            { title: 'On nothing there yet', tags: ['light', 'odd'] },
        ]);
        expect(groupTagsAt(base, 'chest', ['light', 'gone'])).toEqual([
            { title: 'Own', tags: ['light', 'odd'] },
            { title: 'On nothing there yet', tags: ['gone'] },
        ]);
    });

    it('are chosen one by one, and without any it takes everything', () => {
        expect(toggleTag('any', 'light')).toEqual(['light']);
        expect(toggleTag(['light'], 'odd')).toEqual(['light', 'odd']);
        expect(toggleTag(['light', 'odd'], 'light')).toEqual(['odd']);
        expect(toggleTag(['odd'], 'odd')).toBe('any');
        expect(withRule({ head: 'any', hand: 'any' }, 'head', undefined)).toEqual({ hand: 'any' });
    });

    it('never open a slot to everything by being removed', () => {
        const rollsOn = { chest: ['light'], head: ['light', 'odd'], hand: 'any' } as const;
        expect(withoutTag(rollsOn, 'light')).toEqual({ head: ['odd'], hand: 'any' });
    });
});

describe('removing a tag', () => {
    const start = (...changes: Change[]) => {
        const storage = { getItem: () => null, setItem() {}, removeItem() {} };
        const draft = createDraft(storage);
        for (const change of changes) draft.set(change);
        const nav = { getAddress: () => parseAddress(''), go() {} };
        const ask = () => Promise.reject(new Error('Nobody to ask'));
        const workshop = createWorkshop(base, draft, ask, nav);
        return { workshop, list: () => draft.list().map(({ change }) => change) };
    };

    it('takes it off every item and affix, each as a change of its own and all as one step', () => {
        const { workshop, list } = start();
        removeTag(workshop, 'light');
        expect(
            list().map((change) => [change.about.id, change.type === 'field' ? change.to : '']),
        ).toEqual([
            ['coat', null],
            ['vest', ['odd']],
            ['sturdy', { chest: ['odd'], head: 'any' }],
            ['nimble', { hand: ['sword'] }],
            ['light', ''],
        ]);
        expect(Object.keys(workshop.drafted.content.itemTags ?? {})).toEqual(['odd']);
        workshop.draft.undo();
        expect(list()).toEqual([]);
    });

    it('leaves nothing of one that only the draft had', () => {
        const about = { type: 'tag', id: 'new1' } as const;
        const { workshop, list } = start(
            { type: 'add', about, fields: { name: 'new', description: '' }, does: '' },
            { type: 'note', about, note: 'Why not' },
            {
                ...{ type: 'field', about: { type: 'item', id: 'coat' }, field: 'tags' },
                ...{ from: ['light'], to: ['light', 'new1'] },
            },
        );
        removeTag(workshop, 'new1');
        expect(list()).toEqual([]);
    });
});
