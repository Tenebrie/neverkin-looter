import { beforeEach, describe, expect, it } from 'vitest';
import { outfitContent as base, workshopOutfits } from '../../tests/support/workshopOutfits.ts';
import { describeAffix } from '../client/statText.ts';
import type { Change, ImplicitWords } from '../net/workshopChanges.ts';
import { parseWorkshopRequest } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import { applyDraft } from './applyDraft.ts';
import { createDraft, getChangeKey } from './draft.ts';
import { listImplicits, readImplicit } from './implicitWords.ts';

const IN_GAME: ImplicitWords = { pieces: 3, text: 'Prick for 7 while [[unarmed]]' };
const change = (
    id: string,
    on: string | null,
    from: ImplicitWords | null,
    to: ImplicitWords | null,
): Change => ({ ...{ type: 'implicit', about: { type: 'outfit', id }, on, from, to } });
const propose = (on: string | null, text: string, pieces = 4) =>
    change('bakers', on, null, { pieces, text });
const reword = (to: Partial<ImplicitWords>) =>
    change('tailors', 'tailorsThimbles', IN_GAME, { ...IN_GAME, ...to });

/** How one change does by itself. */
function apply(one: Change) {
    const { content, states } = applyDraft(base, [one], workshopOutfits);
    return { content, state: states.get(getChangeKey(one)) };
}
/** What the tooltip of a piece says of its implicit. */
const readLines = (content: Content, kind: string) => {
    const { implicit } = content.items?.[kind] ?? {};
    return implicit
        ? describeAffix(content, { id: 0, kind }, implicit).map(({ text }) => text)
        : undefined;
};

describe('an implicit in the draft', () => {
    it('shows on its piece as it was written, with the pieces it needs', () => {
        const { content, state } = apply(propose('bakersApron', 'Bake bread\nGain +2 armor'));
        expect(state).toBe('open');
        expect(readLines(content, 'bakersApron')).toEqual(['Bake bread', 'Gain +2 armor']);
        expect(content.implicits?.['bakersApron']?.pieces).toBe(4);
        // The game itself stays as it is, and so do other outfits.
        expect(base.items?.bakersApron?.implicit).toBeUndefined();
        expect(readLines(content, 'tailorsThimbles')).toEqual([IN_GAME.text]);
    });

    it('leaves the others of its outfit alone', () => {
        const more = change('tailors', 'tailorsCoat', null, { pieces: 1, text: 'Sew' });
        const { content } = applyDraft(base, [more, reword({ pieces: 5 })], workshopOutfits);
        expect(listImplicits(content, workshopOutfits.tailors!)).toEqual([
            { on: 'tailorsThimbles', pieces: 5, text: IN_GAME.text },
            { on: 'tailorsCoat', pieces: 1, text: 'Sew' },
            { on: 'tailorsSlippers', pieces: 1, text: 'Walk softly' },
        ]);
    });

    it('goes when it is taken away, or when nothing is left of its words', () => {
        const gone = change('tailors', 'tailorsThimbles', IN_GAME, null);
        for (const one of [gone, reword({ text: ' ' })]) {
            const { content, state } = apply(one);
            expect(state).toBe('open');
            expect(readImplicit(content, 'tailorsThimbles')).toBeNull();
            expect(readImplicit(content, 'tailorsSlippers')).not.toBeNull();
        }
    });

    it('waits for its piece', () => {
        const { content, state } = apply(propose(null, 'Bake bread'));
        expect(state).toBe('open');
        expect(listImplicits(content, workshopOutfits.bakers!)).toEqual([]);
    });

    it('knows what the game has done since', () => {
        const old = { pieces: 2, text: 'Sew' };
        const since = (to: ImplicitWords) => apply(change('tailors', 'tailorsThimbles', old, to));
        expect(since(IN_GAME).state).toBe('done');
        expect(since({ ...IN_GAME, pieces: 4 }).state).toBe('moved');
        expect(since({ ...old, text: 'Sew more' }).state).toBe('moved');
        expect(apply(propose('tailorsCoat', 'Bake')).state).toBe('gone');
        expect(apply(change('smiths', 'coat', null, IN_GAME)).state).toBe('gone');
    });

    it('leaves a note on an outfit open for as long as there is one', () => {
        const note = (id: string): Change => ({
            ...{ type: 'note', about: { type: 'outfit', id }, note: 'More flour' },
        });
        expect(apply(note('bakers')).state).toBe('open');
        expect(apply(note('smiths')).state).toBe('gone');
    });
});

describe('what is written about an outfit', () => {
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
    const list = (draft: ReturnType<typeof createDraft>) =>
        draft.list().map(({ change: one }) => one);
    const proposal = propose('bakersApron', 'Bake bread');
    const note: Change = {
        ...{ type: 'note', about: { type: 'outfit', id: 'bakers' }, note: 'More flour' },
    };

    it('survives a reload, and is read again from what was sent', () => {
        const draft = createDraft(storage);
        draft.set(proposal);
        draft.set(note);
        const changes = list(createDraft(storage));
        expect(changes).toEqual([proposal, note]);
        const request = { type: 'send', id: 1, note: '', changes };
        expect(parseWorkshopRequest(JSON.stringify(request))).toEqual(request);
    });

    it('is one change for each piece, which goes once it is as in the game', () => {
        const draft = createDraft(storage);
        draft.set(propose('bakersApron', ''));
        draft.set(proposal);
        const other = propose('bakersMitts', 'Hold hot things', 1);
        draft.set(other);
        expect(list(draft)).toEqual([proposal, other]);
        draft.set(change('bakers', 'bakersApron', null, null));
        expect(list(draft)).toEqual([other]);
    });

    it.each([
        { ...proposal, on: 3 },
        { ...proposal, on: undefined },
        { ...proposal, to: { pieces: 0, text: '' } },
        { ...proposal, to: { pieces: 3 } },
        { ...proposal, from: undefined },
        { ...proposal, about: { type: 'item', id: 'bakersApron' } },
        { ...proposal, about: { type: 'place', id: 'torso' } },
        { ...note, about: { type: 'outfit', id: '../x' } },
    ])('is refused when it makes no sense: %j', (one) => {
        const request = { type: 'send', id: 1, note: '', changes: [one] };
        expect(parseWorkshopRequest(JSON.stringify(request))).toBeUndefined();
    });
});
