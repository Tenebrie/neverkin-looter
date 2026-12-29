import { expect, it } from 'vitest';
import { createTriedCues } from './triedCues.ts';

const def = { candidates: ['a-1'], loudness: -6, pitch: 3, variation: 2, voices: 1 };
const base = { hit: def, swing: def };
const setting = (cue: string, to: number) => ({
    change: { type: 'setting', cue, setting: 'loudness', from: -6, to },
});

it('follows the sliders of the workshop, and goes back with them', () => {
    let kept: string | null = JSON.stringify([setting('hit', 4), setting('gone', 1)]);
    const { cues, update } = createTriedCues(base, { getItem: () => kept });
    expect(cues.hit).toEqual({ ...def, loudness: 4 });
    expect(cues.swing).toEqual(def);
    expect(Object.keys(cues)).toEqual(['hit', 'swing']);
    kept = null;
    update();
    expect(cues).toEqual(base);
});

it.each(['{', '{}', '[null, 1, {}]', JSON.stringify([setting('hit', 1000)])])(
    'ignores a draft that makes no sense: %s',
    (kept) => {
        expect(createTriedCues(base, { getItem: () => kept }).cues).toEqual(base);
    },
);
