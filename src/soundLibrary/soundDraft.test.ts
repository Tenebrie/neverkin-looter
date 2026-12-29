import { beforeEach, describe, expect, it } from 'vitest';
import type { SoundChange } from '../net/soundChanges.ts';
import type { LibraryCues } from './soundDraft.ts';
import {
    applySoundChanges,
    canLoseSound,
    createSetting,
    createSoundDraft,
    createUses,
    findHeardCue,
    findPileChange,
    isDone,
    listUses,
    toLatest,
} from './soundDraft.ts';

const plain = { loudness: -4, pitch: 1, variation: 2, voices: 3 };
const base: LibraryCues = {
    swing: { ...plain, candidates: ['swing-a'] },
    hit: { ...plain, candidates: ['hit-a', 'hit-b'] },
    slam: { ...plain, candidates: ['slam-a'] },
    hoofHit: { ...plain, loudness: -3, candidates: ['punch-a'] },
    hoofSlam: { ...plain, candidates: ['slam-a'] },
    loot: { ...plain, candidates: ['loot-a'] },
};
const apply = (...changes: (SoundChange | undefined)[]) =>
    applySoundChanges(
        base,
        changes.filter((change) => change !== undefined),
    );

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

describe('changes to cues', () => {
    it('set how it is played, and leave the game’s own cues alone', () => {
        const cues = apply(createSetting(base, 'hit', 'loudness', -8));
        expect(cues.hit).toEqual({ ...base.hit, loudness: -8 });
        expect(base.hit.loudness).toBe(-4);
    });

    it('move a sound, or use it for another cue as well', () => {
        const moved = apply(createUses(base, 'hit-a', ['slam']));
        expect(moved.hit.candidates).toEqual(['hit-b']);
        expect(moved.slam.candidates).toEqual(['slam-a', 'hit-a']);
        const shared = apply(createUses(base, 'hit-a', ['hit', 'loot']));
        expect(shared.hit.candidates).toEqual(['hit-a', 'hit-b']);
        expect(listUses(shared, 'hit-a')).toEqual(['hit', 'loot']);
    });

    it('give a cell its first sound, which is played like what was heard before', () => {
        // The closest to blunt is a hoof.
        const uses = createUses(base, 'hit-a', ['bluntHit']);
        expect(apply(uses).bluntHit).toEqual({ ...base.hoofHit, candidates: ['hit-a'] });
        const louder = createSetting(base, 'bluntHit', 'loudness', 1);
        expect(louder).toMatchObject({ from: -3, to: 1 });
        // In whichever order they were made.
        for (const cues of [apply(uses, louder), apply(louder, uses)])
            expect(cues.bluntHit?.loudness).toBe(1);
        expect(apply(louder).bluntHit).toBeUndefined();
    });

    it('never silence what nothing stands in for', () => {
        expect(canLoseSound(base, 'hoofHit')).toBe(true);
        expect(canLoseSound(base, 'hit')).toBe(true);
        expect(canLoseSound(base, 'slam')).toBe(false);
        expect(canLoseSound(base, 'loot')).toBe(false);
        const cues = apply(createUses(base, 'loot-a', []), createUses(base, 'punch-a', []));
        expect(cues.loot?.candidates).toEqual(['loot-a']);
        expect(cues.hoofHit?.candidates).toEqual([]);
    });

    it('do nothing for a cue that is gone', () => {
        expect(createSetting(base, 'gone', 'pitch', 1)).toBeUndefined();
        const cues = apply(
            { type: 'setting', cue: 'gone', setting: 'pitch', from: 0, to: 1 },
            createUses(base, 'hit-a', ['hit', 'gone']),
        );
        expect(cues).toEqual(base);
    });

    it('are done once the game has them, and are sent from what it has now', () => {
        const old: SoundChange = {
            ...{ type: 'setting', cue: 'hit', setting: 'loudness', from: -6, to: -4 },
        };
        expect(isDone(base, old)).toBe(true);
        expect(toLatest(base, { ...old, to: -2 })).toEqual({ ...old, from: -4, to: -2 });
        expect(isDone(base, { type: 'cues', sound: 'hit-a', from: [], to: ['hit'] })).toBe(true);
    });
});

describe('a sound on the pile', () => {
    const spare = { sound: 'hit-spare', cue: 'hit', why: 'Too bright' };
    const keep: SoundChange = {
        ...{ type: 'pile', sound: 'hit-spare', cue: 'hit', decision: 'great', comment: 'Warm' },
    };

    it('is undecided until the draft says more, which can be taken back', () => {
        const draft = createSoundDraft(storage);
        const open = { ...keep, decision: 'open', comment: '' } as const;
        expect(findPileChange(draft, spare)).toEqual(open);
        draft.set({ ...open, comment: 'Warm' });
        draft.settle();
        draft.set(keep);
        expect(findPileChange(createSoundDraft(storage), spare)).toEqual(keep);
        expect(draft.list()).toHaveLength(1);
        draft.undo();
        expect(findPileChange(draft, spare)).toEqual({ ...open, comment: 'Warm' });
        draft.set({ ...open, comment: ' ' });
        expect(draft.list()).toEqual([]);
    });

    it('changes nothing about the cues of the game', () => {
        expect(apply(keep)).toEqual(base);
    });

    it('is done with once it has left the pile, as far as that is known', () => {
        expect(isDone(base, keep, [spare])).toBe(false);
        expect(isDone(base, keep, [])).toBe(true);
        expect(isDone(base, keep, undefined)).toBe(false);
    });

    it('is compared with what is heard for its cue, also if that is borrowed', () => {
        expect(findHeardCue(base, 'bluntHit')).toBe('hoofHit');
        expect(findHeardCue(base, 'hoofHit')).toBe('hoofHit');
        expect(findHeardCue(base, 'loot')).toBe('loot');
    });
});

describe('the draft', () => {
    const set = (draft: ReturnType<typeof createSoundDraft>, to: number) => {
        const change = createSetting(base, 'hit', 'pitch', to);
        if (change) draft.set(change);
    };

    it('has one change for each slider and sound, which goes once that is as it was', () => {
        const draft = createSoundDraft(storage);
        set(draft, 2);
        set(draft, 3);
        draft.set(createUses(base, 'hit-a', ['slam']));
        expect(createSoundDraft(storage).list()).toEqual(draft.list());
        expect(draft.list()).toHaveLength(2);
        set(draft, 1);
        draft.set(createUses(base, 'hit-a', ['hit']));
        expect(draft.list()).toEqual([]);
        expect(stored.size).toBe(0);
    });

    it('takes back what one drag did as one step', () => {
        const draft = createSoundDraft(storage);
        for (const to of [1.5, 2, 2.5]) set(draft, to);
        draft.settle();
        for (const to of [3, 3.5]) set(draft, to);
        draft.undo();
        expect(draft.list()).toMatchObject([{ change: { from: 1, to: 2.5 } }]);
        draft.undo();
        expect(draft.list()).toEqual([]);
    });

    it('leaves out what makes no sense', () => {
        const change = createUses(base, 'hit-a', ['slam']);
        const entries = [{ change }, { change: { ...change, sound: '../a' } }, null];
        stored.set('entailorment-sounds', JSON.stringify(entries));
        expect(createSoundDraft(storage).list()).toEqual([{ change }]);
    });
});
