import { expect, it } from 'vitest';
import { joinSentences } from './sentences.ts';

it('leaves a single sentence without a full stop', () => {
    expect(joinSentences('It burns')).toBe('It burns');
    expect(joinSentences(undefined, 'It burns', '')).toBe('It burns');
    expect(joinSentences()).toBe('');
});

it('gives each of several the full stop that it lacks', () => {
    expect(joinSentences('It burns', 'Is it hot? Yes.', 'Run!')).toBe(
        'It burns. Is it hot? Yes. Run!',
    );
});
