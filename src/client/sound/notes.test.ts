import { expect, it } from 'vitest';
import type { CueDef } from './cues.ts';
import type { CueCall, Speaker, Voice } from './voices.ts';
import { createVoices } from './voices.ts';

const base = { loudness: 0, pitch: 0, variation: 0, voices: 6 };
const cues: Record<'tune' | 'spaced' | 'layered' | 'low', CueDef<'tune' | 'low'>> = {
    tune: { ...base, candidates: ['tune-a'] },
    spaced: { ...base, candidates: ['spaced-a'], spacing: 0.3 },
    layered: { ...base, candidates: ['layered-a'], layers: [{ cue: 'low', loudness: -3 }] },
    low: { ...base, candidates: ['low-a'], voices: 2 },
};
type Name = keyof typeof cues;
function setup() {
    const log: string[] = [];
    const speaker: Speaker = {
        getSeconds: () => 1,
        start: (voice) => log.push(`start ${voice.note}`),
        change: (voice) => log.push(`change ${voice.note}`),
        stop: (voice) => log.push(`stop ${voice.note}`),
        duck() {},
    };
    return {
        voices: createVoices<Name>(
            cues,
            speaker,
            () => false,
            () => 0.5,
        ),
        log,
    };
}
const call = (cue: Name, note?: number, more: Partial<CueCall<Name>> = {}): CueCall<Name> => ({
    ...{ cue, importance: 'own', fade: 0, pan: 0, note, ...more },
});
const notes = (heard: readonly Voice[]) => heard.map(({ note }) => note);

it('plays several notes of one moment as a chord, each at its pitch', () => {
    const { voices } = setup();
    const heard = voices.play(
        [0, 4, 7, 12].map((note) => call('tune', note)),
        0,
    );
    expect(notes(heard)).toEqual([0, 4, 7, 12]);
    expect(heard.map(({ rate }) => rate)).toEqual([0, 4, 7, 12].map((note) => 2 ** (note / 12)));
});
it('merges the same note from two players, also with one that has no note of its own', () => {
    const { voices, log } = setup();
    voices.play([call('tune', 5), call('tune', 5, { importance: 'friend' })], 0);
    voices.play([call('tune'), call('tune', 0)], 0.5);
    expect(log).toEqual(['start 5', 'change 5', 'start 0', 'change 0']);
});
it('ends when its sound does, higher ones sooner', () => {
    const { voices } = setup();
    const [low, high] = voices.play([call('tune', -12), call('tune', 12)], 0);
    expect([low?.endsAt, high?.endsAt]).toEqual([2, 0.5]);
});
it('keeps to the most voices, whatever the notes', () => {
    const { voices, log } = setup();
    for (let note = 0; note < 9; note++) voices.play([call('tune', note)], note * 0.05);
    expect(log.filter((one) => one.startsWith('stop'))).toHaveLength(3);
});
