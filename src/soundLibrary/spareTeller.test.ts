import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SpareVerdict } from '../net/soundChanges.ts';
import { createSoundDraft } from './soundDraft.ts';
import { createSpareTeller } from './spareTeller.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function open(kept = new Map<string, string>()) {
    const storage = {
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => void kept.set(key, value),
        removeItem: (key: string) => void kept.delete(key),
    };
    const draft = createSoundDraft(storage, () => teller.refresh());
    const said: (readonly SpareVerdict[])[] = [];
    const server = { isThere: true };
    const teller = createSpareTeller(draft, storage, (verdicts) => {
        if (!server.isThere) return Promise.reject(new Error('Nobody there'));
        said.push(verdicts);
        return Promise.resolve();
    });
    teller.refresh();
    const say = (comment: string, decision: SpareVerdict['decision'] = 'open') =>
        draft.set({ type: 'pile', sound: 'hit-a', cue: 'hit', decision, comment });
    const wait = () => vi.advanceTimersByTimeAsync(5000);
    return { kept, draft, said, server, say, wait };
}

it('tells a comment whole once it is typed, and only once', async () => {
    const { said, say, wait } = open();
    for (const text of ['W', 'Wa', 'Warm']) say(text);
    await wait();
    await wait();
    expect(said).toMatchObject([[{ sound: 'hit-a', comment: 'Warm' }]]);
});

it('tells when something is taken back', async () => {
    const { said, say, wait, draft } = open();
    say('', 'never');
    await wait();
    draft.remove('pile hit-a');
    await wait();
    expect(said.at(-1)).toMatchObject([{ sound: 'hit-a', decision: 'open', comment: '' }]);
    await wait();
    expect(said).toHaveLength(2);
});

it('tells what an earlier visit couldn’t, and nothing that it could', async () => {
    const first = open();
    first.server.isThere = false;
    first.say('Warm', 'great');
    await first.wait();
    expect(first.said).toEqual([]);
    const second = open(first.kept);
    await second.wait();
    expect(second.said).toMatchObject([[{ decision: 'great', comment: 'Warm' }]]);
    const third = open(first.kept);
    await third.wait();
    expect(third.said).toEqual([]);
});
