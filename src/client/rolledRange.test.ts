import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { describeRange, mergeLines } from './rolledRange.ts';

it('shows a range where the numbers of two lines differ, and nowhere else', () => {
    expect(mergeLines('+5% cold', '+9% cold')).toBe('*+5–9%* cold');
    expect(mergeLines('Gain 4 might for 1.5 s', 'Gain 12 might for 1.5 s')).toBe(
        'Gain *4–12* might for 1.5 s',
    );
    // Some fall as they get better.
    expect(mergeLines('below 40% health', 'below 35% health')).toBe('below *35–40%* health');
    expect(mergeLines('Nothing', 'Nothing')).toBe('Nothing');
});

it('says what a real affix could roll', () => {
    const [tier] = content.affixes.fireproof.tiers;
    if (!tier) throw new Error('No tier');
    const item = { id: 1, kind: 'quiltedVest', level: 1 };
    const [line = ''] = describeRange(content, item, 'fireproof', tier);
    expect(line).toContain(`${tier.min}–${tier.max}%`);
});
