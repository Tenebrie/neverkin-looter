import { beforeEach, describe, expect, it } from 'vitest';
import type { Change } from '../net/workshopChanges.ts';
import { createDraft, getChangeKey, STORED_AS } from './draft.ts';

let stored: Map<string, string>;
let storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
beforeEach(() => {
    stored = new Map();
    storage = {
        getItem: (key) => stored.get(key) ?? null,
        setItem: (key, value) => void stored.set(key, value),
        removeItem: (key) => void stored.delete(key),
    };
});

const coat = { type: 'item', id: 'coat' } as const;
const rename = (to: string): Change => ({
    ...{ type: 'field', about: coat, field: 'name', from: 'Coat', to },
});
const note = (text: string): Change => ({ type: 'note', about: coat, note: text });
const list = (draft: ReturnType<typeof createDraft>) => draft.list().map(({ change }) => change);

describe('the draft', () => {
    it('survives a reload', () => {
        createDraft(storage).set(rename('Cloak'));
        expect(list(createDraft(storage))).toEqual([rename('Cloak')]);
    });

    it('has one change for each thing, which goes once that is as it was', () => {
        const draft = createDraft(storage);
        draft.set(rename('Cloak'));
        draft.set(note('Too long'));
        draft.set(rename('Cape'));
        expect(list(draft)).toEqual([rename('Cape'), note('Too long')]);
        draft.set(rename('Coat'));
        draft.set(note(' '));
        expect(list(draft)).toEqual([]);
        expect(stored.size).toBe(0);
    });

    it('takes back any change by itself, whenever it was made', () => {
        const draft = createDraft(storage);
        draft.set(rename('Cloak'));
        draft.set(note('Too long'));
        draft.remove(getChangeKey(rename('')));
        expect(list(draft)).toEqual([note('Too long')]);
        draft.undo();
        expect(list(draft)).toEqual([rename('Cloak'), note('Too long')]);
    });

    it('takes what was typed in one go back in one go', () => {
        const draft = createDraft(storage);
        for (const text of ['C', 'Ca', 'Cap']) draft.set(rename(text));
        draft.settle();
        draft.set(rename('Cape'));
        expect(draft.undo()).toBe(true);
        expect(list(draft)).toEqual([rename('Cap')]);
        expect(draft.undo()).toBe(true);
        expect(list(draft)).toEqual([]);
        expect(draft.undo()).toBe(false);
    });

    it('makes several changes in one step, and takes back others with them', () => {
        const draft = createDraft(storage);
        draft.set(note('Too long'));
        draft.replaceAll([rename('Cloak'), rename('Cape')], [getChangeKey(note(''))]);
        expect(list(draft)).toEqual([rename('Cape')]);
        draft.undo();
        expect(list(draft)).toEqual([note('Too long')]);
    });

    it('remembers what was sent until it changes again', () => {
        const draft = createDraft(storage);
        draft.set(rename('Cloak'));
        draft.set(note('Too long'));
        draft.markSent(list(draft), 'a-folder');
        const reloaded = createDraft(storage);
        expect(reloaded.list().map(({ sentIn }) => sentIn)).toEqual(['a-folder', 'a-folder']);
        reloaded.set(rename('Cape'));
        expect(reloaded.list().map(({ sentIn }) => sentIn)).toEqual([undefined, 'a-folder']);
    });

    it.each(['no JSON', '{}', '[null, 3, {"change": {"type": "field"}}]'])(
        'starts empty from %s',
        (text) => {
            stored.set(STORED_AS, text);
            expect(list(createDraft(storage))).toEqual([]);
        },
    );
});
