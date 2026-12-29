import { beforeEach, describe, expect, it } from 'vitest';
import { outfitContent as base, workshopOutfits } from '../../tests/support/workshopOutfits.ts';
import { describeAffix } from '../client/statText.ts';
import type { Change, ImplicitWords } from '../net/workshopChanges.ts';
import { parseWorkshopRequest } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import { applyDraft } from './applyDraft.ts';
import { createDraft, getChangeKey } from './draft.ts';
import { NO_IMPLICIT, readImplicit } from './implicitWords.ts';

const IN_GAME: ImplicitWords = { on: 'tailorsThimbles', text: 'Prick for 7 while [[unarmed]]' };
const change = (id: string, from: ImplicitWords, to: ImplicitWords): Change => ({
    ...{ type: 'implicit', about: { type: 'outfit', id }, from, to },
});
const propose = (to: ImplicitWords) => change('bakers', NO_IMPLICIT, to);
const reword = (to: Partial<ImplicitWords>) => change('tailors', IN_GAME, { ...IN_GAME, ...to });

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
    it('shows on its piece as it was written', () => {
        const { content, state } = apply(
            propose({ on: 'bakersApron', text: 'Bake bread\nGain +2 armor' }),
        );
        expect(state).toBe('open');
        expect(readLines(content, 'bakersApron')).toEqual(['Bake bread', 'Gain +2 armor']);
        // The game itself stays as it is, and so do other outfits.
        expect(base.items?.bakersApron?.implicit).toBeUndefined();
        expect(readLines(content, 'tailorsThimbles')).toEqual([IN_GAME.text]);
    });

    it('moves to another piece, and leaves the first', () => {
        const { content } = apply(reword({ on: 'tailorsCoat' }));
        expect(readLines(content, 'tailorsThimbles')).toBeUndefined();
        expect(readLines(content, 'tailorsCoat')).toEqual([IN_GAME.text]);
    });

    it('goes when nothing is left of its words', () => {
        const { content, state } = apply(reword({ text: ' ' }));
        expect(state).toBe('open');
        expect(readImplicit(content, workshopOutfits.tailors!)).toEqual(NO_IMPLICIT);
    });

    it('waits for its piece', () => {
        const { content, state } = apply(propose({ on: null, text: 'Bake bread' }));
        expect(state).toBe('open');
        expect(readImplicit(content, workshopOutfits.bakers!)).toEqual(NO_IMPLICIT);
    });

    it('knows what the game has done since', () => {
        const old = { on: 'tailorsCoat', text: 'Sew' };
        expect(apply(change('tailors', old, IN_GAME)).state).toBe('done');
        expect(apply(change('tailors', old, { ...old, text: 'Sew more' })).state).toBe('moved');
        expect(apply(propose({ on: 'tailorsCoat', text: 'Bake' })).state).toBe('gone');
        expect(apply(change('smiths', NO_IMPLICIT, IN_GAME)).state).toBe('gone');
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
    const proposal = propose({ on: 'bakersApron', text: 'Bake bread' });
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

    it('is one change, which goes once it is as in the game', () => {
        const draft = createDraft(storage);
        draft.set(propose({ on: 'bakersApron', text: '' }));
        draft.set(proposal);
        expect(list(draft)).toEqual([proposal]);
        draft.set(propose(NO_IMPLICIT));
        expect(list(draft)).toEqual([]);
    });

    it.each([
        { ...proposal, to: { on: 3, text: '' } },
        { ...proposal, to: { on: 'bakersApron' } },
        { ...proposal, from: undefined },
        { ...proposal, about: { type: 'item', id: 'bakersApron' } },
        { ...proposal, about: { type: 'place', id: 'torso' } },
        { ...note, about: { type: 'outfit', id: '../x' } },
    ])('is refused when it makes no sense: %j', (one) => {
        const request = { type: 'send', id: 1, note: '', changes: [one] };
        expect(parseWorkshopRequest(JSON.stringify(request))).toBeUndefined();
    });
});
