import { expect, it } from 'vitest';
import type { Attention } from '../net/attention.ts';
import { createAttentionMeter } from './attentionMeter.ts';

it('adds up what each second went to, and leaves out the time in a hidden tab', () => {
    const sent: Attention[] = [];
    const watch = createAttentionMeter((attention) => sent.push(attention));
    watch(0.25, { activity: 'walk', read: undefined, seen: [7, 8] });
    watch(60, { activity: 'walk', read: 7, seen: [7, 8] });
    watch(0.25, { activity: 'inventory', read: 7, seen: [7] });
    expect(sent).toEqual([]);
    watch(0.5, { activity: 'inventory', read: 7, seen: [] });
    watch(0.25, { activity: 'fight', read: undefined, seen: [] });
    expect(sent).toEqual([
        {
            activities: { walk: 0.25, inventory: 0.75 },
            read: { 7: 0.75 },
            seen: { 7: 0.5, 8: 0.25 },
        },
    ]);
});
