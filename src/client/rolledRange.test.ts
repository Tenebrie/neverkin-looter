import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { describeRange, listRolledRanges, mergeLines } from './rolledRange.ts';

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
    const [line = ''] = describeRange(content, item, 'fireproof');
    expect(line).toContain(`${tier.min}–${tier.max}%`);
});

it('lists what each number that rolled could have been, in the order of the line', () => {
    const line = (might: number, percent: number) =>
        `Gain ${might} might for 1.5 s, and +${percent}% haste`;
    const list = (low: string, high: string) =>
        listRolledRanges(line(7, 12), line(15, 25), low, high);
    expect(list(line(5, 10), line(8, 14))).toEqual(['5–8', '10–14%']);
    expect(list(line(8, 14), line(5, 10))).toEqual(['5–8', '10–14%']);
    expect(list(line(7, 12), line(7, 14))).toEqual([undefined, '12–14%']);
    expect(listRolledRanges('Nothing', 'Nothing', 'Nothing', 'Nothing')).toEqual([]);
});
