import { expect, it, vi } from 'vitest';
import { createLastHeard } from './lastHeard.ts';
import { createSoundVotes } from './soundVotes.ts';
import type { Voice } from './voices.ts';

const createStorage = () => {
    const items = new Map<string, string>();
    return {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => void items.set(key, value),
    };
};

it('keeps votes after a reload, and tells of each', () => {
    const storage = createStorage();
    const onVote = vi.fn();
    const votes = createSoundVotes(storage, onVote);
    votes.toggle('hit-a', 'out');
    votes.toggle('hit-b', 'more');
    expect(onVote.mock.calls).toEqual([
        ['hit-a', { verdict: 'out', comment: '' }],
        ['hit-b', { verdict: 'more', comment: '' }],
    ]);
    const later = createSoundVotes(storage, onVote);
    expect(later.isOut('hit-a')).toBe(true);
    expect(later.isOut('hit-b')).toBe(false);
    expect(later.get('hit-b').verdict).toBe('more');
    expect(later.get('hit-c')).toEqual({ verdict: 'none', comment: '' });
});

it('takes a vote back when it is given again, and changes it for another', () => {
    const onVote = vi.fn();
    const votes = createSoundVotes(createStorage(), onVote);
    votes.toggle('hit-a', 'more');
    votes.toggle('hit-a', 'out');
    expect(votes.get('hit-a').verdict).toBe('out');
    votes.toggle('hit-a', 'out');
    expect(votes.get('hit-a').verdict).toBe('none');
    expect(onVote).toHaveBeenLastCalledWith('hit-a', { verdict: 'none', comment: '' });
    expect(votes.clear('hit-a')).toBe(false);
    expect(onVote).toHaveBeenCalledTimes(3);
});

it('keeps why, with or without a verdict, until that is taken back too', () => {
    const storage = createStorage();
    const onVote = vi.fn();
    const votes = createSoundVotes(storage, onVote);
    votes.comment('hit-a', ' Too wet ');
    expect(onVote).toHaveBeenLastCalledWith('hit-a', { verdict: 'none', comment: 'Too wet' });
    votes.toggle('hit-a', 'out');
    votes.toggle('hit-a', 'out');
    expect(createSoundVotes(storage, onVote).get('hit-a')).toEqual({
        verdict: 'none',
        comment: 'Too wet',
    });
    // The same again is nothing new.
    votes.comment('hit-a', 'Too wet');
    expect(onVote).toHaveBeenCalledTimes(3);
    expect(votes.clear('hit-a')).toBe(true);
    expect(votes.get('hit-a').comment).toBe('');
});

it('starts without votes if what is stored is broken', () => {
    const storage = createStorage();
    storage.setItem('entailorment-sound-votes', '{oh');
    expect(createSoundVotes(storage, () => {}).get('hit-a').verdict).toBe('none');
});

const hear = (...sounds: string[]) =>
    sounds.map((sound) => ({ cue: sound.split('-')[0], sound }) as Voice);

it('offers what was heard in the last 10 s, the most frequent first, and the latest of equals', () => {
    const last = createLastHeard();
    last.add(hear('horn-a'), 0);
    last.add(hear('hit-a', 'hit-b', 'swing-a'), 5);
    last.add(hear('hit-a'), 6);
    last.add(hear('loot-a'), 12);
    expect(last.list(12).map(({ sound, count }) => [sound, count])).toEqual([
        ['hit-a', 2],
        ['loot-a', 1],
        ['swing-a', 1],
        ['hit-b', 1],
    ]);
    expect(last.list(15.5).map(({ sound }) => sound)).toEqual(['loot-a', 'hit-a']);
    last.forget();
    expect(last.list(12)).toEqual([]);
});
