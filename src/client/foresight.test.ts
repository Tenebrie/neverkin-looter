import { expect, it } from 'vitest';
import type { SimEvent } from '../sim/events.ts';
import { createForesight } from './foresight.ts';

const hit = (target: number, more = {}): SimEvent => ({
    ...{ type: 'hit', source: 1, target, amount: 5, damageType: 'physical' },
    ...more,
});

it('confirms each hit that was shown once, whatever it dealt', () => {
    const foresight = createForesight();
    foresight.note(hit(2), 100);
    expect(foresight.confirm(hit(3), 100)).toBe(false);
    expect(foresight.confirm(hit(2, { amount: 9, critical: true }), 103)).toBe(true);
    expect(foresight.confirm(hit(2), 103)).toBe(false);
});

it('never takes what an item or a buff did for a hit of a skill', () => {
    const foresight = createForesight();
    foresight.note(hit(2), 100);
    expect(foresight.confirm(hit(2, { cause: 'item' }), 100)).toBe(false);
    expect(foresight.confirm(hit(2, { unforeseen: true }), 100)).toBe(false);
    expect(foresight.confirm(hit(2), 100)).toBe(true);
});

it('hides nothing later because of a hit that never came', () => {
    const foresight = createForesight();
    foresight.note(hit(2), 100);
    foresight.forget(300);
    expect(foresight.confirm(hit(2), 300)).toBe(false);
});
