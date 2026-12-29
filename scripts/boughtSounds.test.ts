import { expect, it } from 'vitest';
import { CUES } from '../src/client/sound/cues.ts';
import { findCue } from '../src/soundLibrary/soundDraft.ts';
import { ALLOWANCE, countCreditsLeft, readBoughtSounds, toBoughtSounds } from './boughtSounds.ts';
import { readAllSounds, toMadeSounds } from './madeSounds.ts';
import { listInUse, listPile } from './soundStandings.ts';

const about = { file: 'a.wav', maker: 'Someone', page: 'https://example.com', id: '1' };

it('has each sound in use, on the pile or rejected', () => {
    const bought = toBoughtSounds({
        'hit-used': about,
        'hit-spare': { ...about, pile: { cue: 'hit', why: 'Too bright' } },
        'hit-wrong': { ...about, rejected: 'Not liked' },
    });
    expect(listInUse(bought)).toEqual(['hit-used']);
    expect(listPile(bought)).toEqual([{ sound: 'hit-spare', cue: 'hit', why: 'Too bright' }]);
});

it('counts what was bought from the allowance, also if it was rejected, and nothing else', () => {
    const bought = toBoughtSounds({
        'hit-asked': about,
        'hit-own': { ...about, allowance: true },
        'hit-wrong': { ...about, allowance: true, rejected: 'Not liked' },
    });
    expect(countCreditsLeft(bought)).toBe(ALLOWANCE - 2);
    expect(countCreditsLeft(readBoughtSounds())).toBeGreaterThanOrEqual(0);
    expect(() => toBoughtSounds({ 'hit-a': { ...about, allowance: false } })).toThrow('allowance');
});

it('refuses a sound in two places, or on the pile without its cue or the reason', () => {
    const pile = { cue: 'hit', why: 'Too bright' };
    const refuse = (standing: object, problem: string) =>
        expect(() => toBoughtSounds({ 'hit-a': { ...about, ...standing } })).toThrow(problem);
    refuse({ pile, rejected: 'Not liked' }, 'hit-a is on the pile and rejected');
    refuse({ rejected: '' }, 'hit-a is rejected without a reason');
    for (const part of [{ cue: 'hit' }, { why: 'Too bright' }, { ...pile, why: '' }, 'hit', null])
        refuse({ pile: part }, 'hit-a is on the pile without its cue or the reason');
});

it('has only sounds on the pile that the workshop can show', () => {
    for (const { sound, cue } of listPile(readAllSounds())) {
        expect(sound).toMatch(/^[a-z][a-zA-Z]*-[a-zA-Z0-9]+$/);
        expect(findCue(CUES, cue), `the cue ${cue} of ${sound}`).toBeDefined();
    }
});

it('refuses a made sound that could not be made again', () => {
    const whole = { prompt: 'A whoosh', seconds: 1, seed: 2, steps: 30 };
    expect(toMadeSounds({ 'hit-a': whole })).toEqual({ 'hit-a': whole });
    for (const part of ['prompt', 'seconds', 'seed', 'steps'])
        expect(() => toMadeSounds({ 'hit-a': { ...whole, [part]: undefined } })).toThrow('hit-a');
    const design = { design: 'hits', id: 'hit_a' };
    expect(toMadeSounds({ 'hit-a': design })).toEqual({ 'hit-a': design });
    expect(() => toMadeSounds({ 'hit-a': { design: 'hits' } })).toThrow('id');
    expect(() => toMadeSounds({ 'hit-a': { ...whole, rejected: '' } })).toThrow('reason');
});
